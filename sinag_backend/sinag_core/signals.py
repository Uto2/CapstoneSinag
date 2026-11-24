from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.utils import timezone
from .models import Enrollment, QuestProgress, QuestAttempt, QuestLine, QuestAssignment, SinagUser, RewardLedger


@receiver(post_save, sender=QuestLine)
def bridge_legacy_assignment(sender, instance, **kwargs):
    # Compatibility for seed/import clients. New assignment API never mutates this FK.
    # Shared per-item Question Bank containers are authorized directly via class/skill, never as class homework.
    if instance.assigned_class_id and instance.content_origin != 'question_bank':
        QuestAssignment.objects.get_or_create(quest=instance, class_ref_id=instance.assigned_class_id, target_student=None,
            defaults={'due_date': instance.due_date})


@receiver(post_save, sender=SinagUser)
def record_new_opening_balance(sender, instance, created, **kwargs):
    if created and instance.current_xp:
        SinagUser.objects.filter(pk=instance.pk).update(lifetime_xp=max(0, instance.current_xp), lifetime_xp_is_estimate=True)
        instance.lifetime_xp = max(0, instance.current_xp)
        instance.lifetime_xp_is_estimate = True
        RewardLedger.objects.create(user=instance, source_key='opening', kind='opening',
            balance_delta=instance.current_xp, earned_delta=0, balance_after=instance.current_xp,
            metadata={'lifetime_history_unknown': True})


@receiver(post_save, sender=Enrollment)
def populate_homework_roster(sender, instance, created, **kwargs):
    if not created:
        return
    QuestProgress.objects.bulk_create([
        QuestProgress(student_id=instance.student_id, quest=assignment.quest, class_ref_id=instance.enrolled_class_id,
                      status='overdue' if assignment.due_date and assignment.due_date < timezone.now() else 'pending')
        for assignment in instance.enrolled_class.quest_assignments.filter(is_active=True, target_student__isnull=True)
    ], ignore_conflicts=True)


@receiver(post_delete, sender=Enrollment)
def remove_homework_roster(sender, instance, **kwargs):
    QuestProgress.objects.filter(student_id=instance.student_id, class_ref_id=instance.enrolled_class_id).delete()
    QuestAttempt.objects.filter(student_id=instance.student_id, class_ref_id=instance.enrolled_class_id,
                                completed_at__isnull=True).update(state='cancelled')
