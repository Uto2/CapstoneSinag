from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import serializers
from sinag_core.models import ContentPackRelease, Problem

class CorePoolStatusView(APIView):
    permission_classes=[IsAuthenticated]
    def get(self,request):
        version=serializers.IntegerField(min_value=1).run_validation(request.query_params.get('release'))
        release=get_object_or_404(ContentPackRelease,version=version,status__in=['active','deprecated','revoked'])
        revoked=Problem.objects.filter(pk__in=release.problem_ids,revoked_at__isnull=False).values_list('pk',flat=True)
        return Response({'status':release.status,'revoked_problem_ids':[str(x) for x in revoked], 'patch':({k:v for k,v in release.patch.items() if k != 'body'} or None),'min_app_version':release.min_app_version})


class CorePoolPatchView(APIView):
    permission_classes=[IsAuthenticated]
    def get(self,request,version):
        release=get_object_or_404(ContentPackRelease,version=version,status__in=['active','deprecated'])
        if not release.patch.get('body'): raise serializers.ValidationError('No patch available.')
        from django.http import HttpResponse
        return HttpResponse(release.patch['body'],content_type='application/json')


class CorePoolGrantsView(APIView):
    permission_classes=[IsAuthenticated]
    def get(self,request):
        from django.utils import timezone
        from datetime import timedelta
        from rest_framework.exceptions import PermissionDenied
        from sinag_core.models import LessonItem, UserMastery, UserMicroSkillMastery, QuestAttempt
        from .access import require_quest_access
        from .core_releases import system_verified
        from .completion import quest_snapshot, content_version
        from bkt_engine.adaptive import initial_state, configuration, place
        from bkt_engine.tiers import PARAMETERS, MODEL_VERSION, DEFAULT_POLICY, WEIGHTED_POLICY
        if request.user.role != 'student': raise PermissionDenied('Student account required.')
        releases=list(ContentPackRelease.objects.filter(status='active').select_related('reviewed_by').order_by('-version'))
        items=LessonItem.objects.filter(type='activity',quest__content_origin='core_pool',module__class_ref__enrollments__student=request.user).select_related('quest__skill','module__class_ref')[:100]
        from .workspace_policy import calculator_policy
        grants=[]
        for item in items:
            q=item.quest
            try: classroom=require_quest_access(request.user,q,item.pk)
            except PermissionDenied: continue
            if not classroom.adaptive_engine_enabled: continue
            rows=quest_snapshot(q);members={str(r['problem_id']) for r in rows}
            release=next((r for r in releases if members and members <= set(r.problem_ids) and system_verified(r)),None)
            if not release: continue
            file=f'g{q.skill.grade_level}_t{q.skill.term_number}'
            if file not in release.file_hashes: continue
            m=UserMastery.objects.filter(user=request.user,skill=q.skill).first()
            config=configuration(q.adaptive_config)
            state=initial_state(place(m.p_l if m else None,config.get('start_tier'),m.current_tier if m and m.model_version==MODEL_VERSION else None))
            exposed=set()
            for snapshot, served, previous in QuestAttempt.objects.filter(student=request.user,quest__skill=q.skill).values_list('content_snapshot','served_step_ids','adaptive_state'):
                for r in snapshot:
                    if previous and str(r['id']) not in served: continue
                    family=r.get('family_id') or (r.get('assessment_metadata') or {}).get('family_id')
                    if family: exposed.add(family)
            state.update(config=config,micro_scores={str(k):v for k,v in UserMicroSkillMastery.objects.filter(user=request.user,micro_skill__skill=q.skill).values_list('micro_skill_id','p_l')},pending=[],assisted_problems=[],scaffold_results={},exposed_families=sorted(exposed))
            grants.append({'owner_id':str(request.user.pk),'quest_id':str(q.pk),'quest_name':q.name,'completion_item_id':str(item.pk),'class_id':str(classroom.pk),
                'release':release.version,'file':file,'sha256':release.file_hashes[file],'content_version':content_version(rows),'valid_until':(timezone.now()+timedelta(days=14)).isoformat(),
                'workspace_policy':calculator_policy(request.user,q,classroom),'state':state,'topic_p_l':m.p_l if m else .3,'model_version':MODEL_VERSION,
                'policy':WEIGHTED_POLICY if classroom.mastery_evidence_policy==WEIGHTED_POLICY else DEFAULT_POLICY,
                'tier_parameters':{k:dict(zip(('p_t','p_s','p_g'),v)) for k,v in PARAMETERS.items()},
                'reviewed_problem_ids':release.problem_ids})
        return Response({'owner_id':str(request.user.pk),'grants':grants})
