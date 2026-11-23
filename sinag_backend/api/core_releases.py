"""Release review and content edits share ordered parent locks (PostgreSQL)."""
import hashlib
import json
from django.db import transaction
from django.core.exceptions import ValidationError
from django.utils import timezone


def lock_quests(ids):
    from sinag_core.models import QuestLine
    list(QuestLine.objects.select_for_update().filter(pk__in=ids).order_by('pk').values_list('pk',flat=True))


def lock_instance(obj):
    from sinag_core.models import Problem
    ids = [obj.quest_id] if isinstance(obj, Problem) else list(Problem.objects.filter(pk=obj.problem_id).values_list('quest_id',flat=True))
    old = type(obj).objects.filter(pk=obj.pk)
    ids += list(old.values_list('quest_id' if isinstance(obj,Problem) else 'problem__quest_id',flat=True))
    lock_quests(ids)
    if isinstance(obj,Problem) and not old.exists():
        from sinag_core.models import released_problem_ids
        if Problem.objects.filter(quest_id=obj.quest_id,pk__in=released_problem_ids()).exists():
            raise ValidationError('Add replacement problems in a new quest, not a shipped quest.')


def lock_instances(objs):
    """Batched equivalent of calling lock_instance() on homogeneous Problem/ScaffoldedStep rows."""
    if not objs:
        return
    from sinag_core.models import Problem, released_problem_ids
    model = type(objs[0])
    is_problem = model is Problem
    pks = [obj.pk for obj in objs if obj.pk is not None]
    if is_problem:
        quest_ids = {obj.quest_id for obj in objs if obj.quest_id is not None}
    else:
        problem_ids = {obj.problem_id for obj in objs if obj.problem_id is not None}
        quest_ids = set(Problem.objects.filter(pk__in=problem_ids).values_list('quest_id', flat=True)) if problem_ids else set()
    existing_rows = (
        list(model.objects.filter(pk__in=pks).values_list('pk', 'quest_id' if is_problem else 'problem__quest_id'))
        if pks else []
    )
    existing_pks = {pk for pk, _ in existing_rows}
    quest_ids.update(qid for _, qid in existing_rows if qid is not None)
    if quest_ids:
        lock_quests(quest_ids)
    if is_problem:
        new_quest_ids = {obj.quest_id for obj in objs if obj.quest_id is not None and obj.pk not in existing_pks}
        if new_quest_ids:
            released_ids = released_problem_ids()
            if released_ids and Problem.objects.filter(quest_id__in=new_quest_ids, pk__in=released_ids).exists():
                raise ValidationError('Add replacement problems in a new quest, not a shipped quest.')


def lock_content_queryset(qs):
    key = 'quest_id' if qs.model.__name__ == 'Problem' else 'problem__quest_id'
    lock_quests(qs.values_list(key,flat=True))


def save_content(obj, write):
    with transaction.atomic():
        lock_instance(obj)
        return write()


def fingerprints(problem_ids):
    from sinag_core.models import Problem
    result={}
    for p in Problem.objects.filter(pk__in=problem_ids).prefetch_related('steps').order_by('pk'):
        data={f.attname:getattr(p,f.attname) for f in p._meta.concrete_fields if f.name not in ['revoked_at','revoked_reason']}
        data['steps']=[{f.attname:getattr(s,f.attname) for f in s._meta.concrete_fields} for s in p.steps.order_by('pk')]
        result[str(p.pk)]=hashlib.sha256(json.dumps(data,sort_keys=True,default=str).encode()).hexdigest()
    return result


def system_verified(release):
    return bool(release and release.status in ['active','deprecated'] and release.reviewed_at and release.reviewed_by_id
        and release.reviewed_by.role == 'admin' and release.reviewed_by.is_superuser and release.reviewed_by.is_active and release.reviewed_at <= timezone.now())


def save_release(release, write):
    from sinag_core.models import ContentPackRelease, Problem
    with transaction.atomic():
        old=ContentPackRelease.objects.filter(pk=release.pk).first()
        members=set(release.problem_ids) | set(old.problem_ids if old else [])
        lock_quests(Problem.objects.filter(pk__in=members).values_list('quest_id',flat=True))
        old=ContentPackRelease.objects.select_for_update().filter(pk=release.pk).first()
        if old and old.status != 'building':
            for key in ['problem_ids','content_fingerprints','manifest_sha256','file_hashes','version','reviewed_by_id','reviewed_at']:
                if getattr(old,key) != getattr(release,key): raise ValidationError('Released membership and review are immutable.')
            if release.status == 'building' or old.status=='revoked' and release.status!='revoked':
                raise ValidationError('A shipped release cannot return to building or be unrevoked.')
        activating=release.status in ['active','deprecated'] and (not old or old.status=='building')
        if activating:
            if not system_verified(release): raise ValidationError('App-admin review is required before activation.')
            if Problem.objects.filter(pk__in=release.problem_ids).exclude(quest__content_origin='core_pool',quest__created_by__isnull=True,quest__is_shared=True,quest__delivery_mode='adaptive').exists():
                raise ValidationError('Core releases must contain system-owned adaptive content.')
            actual=fingerprints(release.problem_ids)
            if not actual or actual != release.content_fingerprints or set(actual)!=set(release.problem_ids):
                raise ValidationError('Content changed since export. Rebuild and review before activation.')
            if Problem.objects.filter(pk__in=release.problem_ids,revoked_at__isnull=False).exists():
                raise ValidationError('Cannot activate revoked content.')
        return write()


def activate_release(release, reviewer):
    if reviewer.role != 'admin' or not reviewer.is_superuser or not reviewer.is_active: raise ValidationError('Active app-admin required.')
    release.reviewed_by=reviewer;release.reviewed_at=timezone.now();release.status='active';release.save()
    return release
