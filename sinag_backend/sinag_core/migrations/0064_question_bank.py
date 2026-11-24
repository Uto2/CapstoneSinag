import uuid
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ('sinag_core', '0063_user_mastery_slip_rate_020'),
    ]

    operations = [
        migrations.AlterField(
            model_name='questline',
            name='content_origin',
            field=models.CharField(
                choices=[
                    ('teacher', 'Teacher'),
                    ('core_pool', 'Core pool'),
                    ('remediation', 'Remediation'),
                    ('question_bank', 'Question bank'),
                ],
                default='teacher',
                max_length=16,
            ),
        ),
        migrations.CreateModel(
            name='QuestionBankItem',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('reviewed_at', models.DateTimeField(blank=True, null=True)),
                ('difficulty_tier', models.CharField(choices=[('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')], default='medium', max_length=8)),
                ('usage_mode', models.CharField(choices=[('bank', 'Adaptive Bank'), ('baseline', 'Common Baseline'), ('remedial', 'Remedial')], default='bank', max_length=16)),
                ('review_status', models.CharField(choices=[('pending', 'Pending'), ('approved', 'Approved'), ('rejected', 'Rejected'), ('archived', 'Archived')], default='pending', max_length=16)),
                ('family_id', models.CharField(blank=True, db_index=True, default='', max_length=64)),
                ('content_payload', models.JSONField(default=dict)),
                ('generation_metadata', models.JSONField(blank=True, default=dict)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('class_ref', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name='bank_items', to='sinag_core.class')),
                ('created_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='created_bank_items', to=settings.AUTH_USER_MODEL)),
                ('micro_skill', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='bank_items', to='sinag_core.microskill')),
                ('published_problem', models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='bank_item', to='sinag_core.problem')),
                ('reviewed_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='reviewed_bank_items', to=settings.AUTH_USER_MODEL)),
                ('skill', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='bank_items', to='sinag_core.skill')),
            ],
            options={
                'db_table': 'QUESTION_BANK_ITEMS',
            },
        ),
        migrations.CreateModel(
            name='BankShortageRequest',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('difficulty_tier', models.CharField(choices=[('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard'), ('any', 'Any')], default='any', max_length=8)),
                ('status', models.CharField(choices=[('open', 'Open'), ('resolved', 'Resolved')], default='open', max_length=16)),
                ('waiting_student_ids', models.JSONField(blank=True, default=list)),
                ('requested_count', models.PositiveSmallIntegerField(default=3)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('resolved_at', models.DateTimeField(blank=True, null=True)),
                ('class_ref', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='bank_shortages', to='sinag_core.class')),
                ('resolved_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='resolved_bank_shortages', to=settings.AUTH_USER_MODEL)),
                ('skill', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='bank_shortages', to='sinag_core.skill')),
            ],
            options={
                'db_table': 'BANK_SHORTAGE_REQUESTS',
            },
        ),
        migrations.AddIndex(
            model_name='questionbankitem',
            index=models.Index(fields=['class_ref', 'skill', 'review_status', 'difficulty_tier'], name='qbank_cls_skl_st_tier_idx'),
        ),
        migrations.AddIndex(
            model_name='questionbankitem',
            index=models.Index(fields=['skill', 'review_status', 'difficulty_tier'], name='qbank_skl_st_tier_idx'),
        ),
        migrations.AddConstraint(
            model_name='questionbankitem',
            constraint=models.CheckConstraint(condition=models.Q(('difficulty_tier__in', ['easy', 'medium', 'hard'])), name='qbank_valid_tier'),
        ),
        migrations.AddConstraint(
            model_name='questionbankitem',
            constraint=models.CheckConstraint(condition=models.Q(('review_status__in', ['pending', 'approved', 'rejected', 'archived'])), name='qbank_valid_status'),
        ),
        migrations.AddIndex(
            model_name='bankshortagerequest',
            index=models.Index(fields=['class_ref', 'status', '-updated_at'], name='shortage_cls_status_idx'),
        ),
        migrations.AddConstraint(
            model_name='bankshortagerequest',
            constraint=models.UniqueConstraint(condition=models.Q(('status', 'open')), fields=('class_ref', 'skill', 'difficulty_tier'), name='unique_open_bank_shortage'),
        ),
    ]
