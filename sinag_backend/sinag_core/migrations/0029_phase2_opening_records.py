from django.db import migrations


def opening_records(apps, schema_editor):
    alias = schema_editor.connection.alias
    Quest = apps.get_model('sinag_core', 'QuestLine')
    Assignment = apps.get_model('sinag_core', 'QuestAssignment')
    Attempt = apps.get_model('sinag_core', 'QuestAttempt')
    User = apps.get_model('sinag_core', 'SinagUser')
    Ledger = apps.get_model('sinag_core', 'RewardLedger')
    for quest in Quest.objects.using(alias).exclude(assigned_class_id=None).iterator():
        assignment, _ = Assignment.objects.using(alias).get_or_create(quest_id=quest.pk,
            class_ref_id=quest.assigned_class_id, defaults={'due_date': quest.due_date})
        Attempt.objects.using(alias).filter(quest_id=quest.pk, class_ref_id=quest.assigned_class_id).update(assignment_id=assignment.pk)
    Attempt.objects.using(alias).all().update(evidence_policy_version='legacy-unversioned')
    Attempt.objects.using(alias).exclude(completed_at=None).update(state='finalized')
    # No historical hint/user links, event times or mastery probabilities are guessed.
    for user in User.objects.using(alias).all().iterator():
        User.objects.using(alias).filter(pk=user.pk).update(lifetime_xp=max(0, user.current_xp), lifetime_xp_is_estimate=True)
        Ledger.objects.using(alias).get_or_create(user_id=user.pk, source_key='opening',
            defaults={'kind': 'opening', 'balance_delta': user.current_xp, 'earned_delta': 0,
                'balance_after': user.current_xp, 'metadata': {'lifetime_history_unknown': True, 'policy': 'opening-balance-v1'}})


class Migration(migrations.Migration):
    dependencies = [('sinag_core', '0028_assessment_event_ledger')]
    operations = [migrations.RunPython(opening_records, migrations.RunPython.noop)]
