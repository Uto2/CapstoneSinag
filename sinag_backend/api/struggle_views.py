from math import ceil
from django.db import transaction
from django.db.models import Count
from django.utils import timezone
from rest_framework import serializers
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied,ValidationError
from django.shortcuts import get_object_or_404
from sinag_core.models import StruggleEvent,Interaction,QuestAttempt,SinagUser,UserMicroSkillMastery,Enrollment,Class,AIDraftJob
from .struggle import ACTIVE,record_event,trigger_for

class StruggleEventsView(APIView):
    permission_classes=[IsAuthenticated]
    def get(self,request):
        if request.user.role!='teacher':raise PermissionDenied('Teacher account required.')
        rows=StruggleEvent.objects.filter(class_ref__teacher=request.user,status__in=ACTIVE).select_related('student','micro_skill','class_ref')
        class_id=request.query_params.get('class_id')
        if class_id:rows=rows.filter(class_ref_id=serializers.UUIDField().run_validation(class_id))
        grouped=list(rows.values('class_ref_id','micro_skill_id','micro_skill__name').annotate(n=Count('student_id',distinct=True)))
        counts={(str(g['class_ref_id']),str(g['micro_skill_id'])):g['n'] for g in grouped}
        names={str(g['micro_skill_id']):g['micro_skill__name'] for g in grouped}
        all_classes=Class.objects.filter(pk__in=[g['class_ref_id'] for g in grouped])
        rows=list(rows[:200])
        jobs={str(j.struggle_event_id):j for j in AIDraftJob.objects.filter(struggle_event_id__in=[e.pk for e in rows],kind='struggle_remediation')}
        sizes={str(c.pk):Enrollment.objects.filter(enrolled_class=c).count() for c in all_classes}
        return Response({'events':[{'id':str(e.pk),'class_id':str(e.class_ref_id),'student_name':e.student.get_full_name() or e.student.username,
            'job_status':jobs[str(e.pk)].status if str(e.pk) in jobs else None,'job_attempts':jobs[str(e.pk)].attempts if str(e.pk) in jobs else 0,'micro_skill_name':e.micro_skill.name,'trigger':e.trigger,'status':e.status,'plan_id':str(e.remediation_plan_id) if e.remediation_plan_id else None} for e in rows],
            'reteach':[{'class_id':c,'micro_skill_id':m,'micro_skill_name':names[m],'student_count':n,'class_size':sizes[c]} for (c,m),n in counts.items() if n>=max(3,ceil(sizes[c]*.30))]})

    @transaction.atomic
    def post(self,request):
        if request.user.role!='student':raise PermissionDenied('Student account required.')
        evidence=request.data.get('evidence')
        ids=evidence.get('interaction_event_ids',[]) if isinstance(evidence,dict) else []
        if not isinstance(ids,list) or not 1<=len(ids)<=50:return Response({'status':'awaiting_confirmed_evidence'},status=202)
        try:ids=[serializers.UUIDField().run_validation(x) for x in ids]
        except ValidationError:return Response({'status':'awaiting_confirmed_evidence'},status=202)
        rows=list(Interaction.objects.filter(event_id__in=ids,user=request.user).select_related('attempt__quest','attempt__class_ref','micro_skill','step').order_by('timestamp','pk'))
        from .reporting import confirmed_observation
        if len(rows)!=len(set(ids)) or not rows or any(not r.attempt_id or not confirmed_observation(r,r.attempt) for r in rows):
            return Response({'status':'awaiting_confirmed_evidence'},status=202)
        attempt=rows[0].attempt;mid=rows[0].micro_skill_id
        if not mid or any(r.attempt_id!=attempt.pk or r.micro_skill_id!=mid for r in rows):return Response({'status':'awaiting_confirmed_evidence'},status=202)
        from .completion import readable_attempt
        readable_attempt(request.user,attempt.quest,attempt.pk)
        user=SinagUser.objects.select_for_update().get(pk=request.user.pk)
        if StruggleEvent.objects.filter(student=user,micro_skill_id=mid,status__in=['resolved','dismissed'],resolved_at__gte=rows[-1].timestamp).exists():
            return Response({'status':'no_new_confirmed_trigger'},status=202)
        micro=get_object_or_404(UserMicroSkillMastery,user=user,micro_skill_id=mid)
        from sinag_core.models import ScaffoldedStep
        scaffolds=list(ScaffoldedStep.objects.filter(problem_id__in=[r.step.problem_id for r in rows],presentation='scaffold').values_list('problem_id','pk'))
        first={r.step_id:r for r in sorted(rows,key=lambda r:r.submission_index,reverse=True)}
        exhausted=any(all(sid in first and not first[sid].is_correct for pid,sid in scaffolds if pid==problem) for problem in {pid for pid,_ in scaffolds})
        trigger=trigger_for(micro.recent,attempt_id=attempt.pk,topic_p=next((r.mastery_after for r in reversed(rows) if r.mastery_after is not None),1),terminal=attempt.terminal_reason,scaffold_exhausted=exhausted)
        event=record_event(user,attempt,micro,trigger,{'interaction_event_ids':[str(x) for x in ids]},source='client_reported')
        return Response({'status':'recorded' if event else 'no_new_confirmed_trigger'},status=201 if event else 202)

class StruggleActionView(APIView):
    permission_classes=[IsAuthenticated]
    @transaction.atomic
    def post(self,request,pk):
        if request.user.role!='teacher':raise PermissionDenied('Teacher account required.')
        event=get_object_or_404(StruggleEvent,pk=pk,class_ref__teacher=request.user)
        Class.objects.select_for_update().get(pk=event.class_ref_id)
        SinagUser.objects.select_for_update().get(pk=event.student_id)
        event=StruggleEvent.objects.select_for_update().get(pk=pk)
        action=request.data.get('action')
        if action=='dismiss':
            event.status='dismissed';event.resolved_at=timezone.now();event.resolved_by=request.user;event.save()
        elif action=='seen' and event.status=='open':event.status='seen';event.save(update_fields=['status'])
        elif action=='draft':
            if event.status in ['dismissed','resolved']:raise ValidationError('This alert is closed.')
            if not event.class_ref.struggle_alerts_enabled:raise ValidationError('Struggle alerts are disabled.')
            if not event.attempt_id or event.attempt.state!='finalized':raise ValidationError('Finish the source run before drafting.')
            from .ai_jobs import request_draft
            request_draft(event,request.user)
        else:raise ValidationError('Choose seen, dismiss or draft.')
        return Response({'status':event.status,'detail':'Draft request accepted. Refresh for worker progress.' if action=='draft' else 'Alert updated.'})
