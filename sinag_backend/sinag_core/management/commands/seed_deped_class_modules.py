"""Provision official DepEd Three-Term BOW & SLM starter modules into SINAG classes.

Supports:
- Upgrading/creating shared 5-problem Homework library quests for all 13 MAT* skills.
- Showcasing all 4 grades (Grades 7, 8, 9, and 10) for a target teacher (e.g. --showcase-teacher teacher1)
  with Terms 1-3 unlocked and empty 0-progress placeholder modules cleaned.
- Non-destructively backfilling starter modules across existing active classes (--all-active-classes).
- Safe read-only dry-run mode by default unless --apply is passed.
"""
import json
import random
import string
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from sinag_core.deped_starter_modules import (
    ensure_grade7_measurement_pilot_skill,
    ensure_shared_deped_quests,
    provision_starter_modules_for_class,
)
from sinag_core.models import Class, SinagUser

DEFAULT_SHOWCASE_CLASS_NAMES = {
    7: "Grade 7 - Charity",
    8: "Grade 8 - Honesty",
    9: "Grade 9 - Wisdom",
    10: "Grade 10 - Integrity",
}

SYNTHETIC_TEST_CLASS_NAMES = ("Master Test Class",)


def _unique_invite_code():
    code = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
    while Class.objects.filter(invite_code=code).exists():
        code = "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
    return code


class Command(BaseCommand):
    help = (
        "Seed 100% in-app official DepEd Three-Term BOW & Central Office SLM starter modules "
        "(notes, polls, and 5-problem verified quizzes) into SINAG classes. Dry-run unless --apply."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--apply",
            action="store_true",
            help="Persist changes to the database. Without --apply, runs as a read-only dry run.",
        )
        parser.add_argument(
            "--showcase-teacher",
            type=str,
            default="",
            help=(
                "Username of a teacher (e.g. teacher1) to showcase across all 4 grades (7-10) "
                "with Terms 1-3 unlocked and empty 0-item placeholder modules cleaned."
            ),
        )
        parser.add_argument(
            "--all-active-classes",
            action="store_true",
            help="Also provision DepEd starter modules non-destructively for other active classes.",
        )
        parser.add_argument(
            "--upgrade-existing",
            action="store_true",
            help="Safely upgrade unedited starter packages in existing classes while preserving teacher edits and history.",
        )
        parser.add_argument(
            "--include-measurement-pilot",
            action="store_true",
            help="Ensure the Grade 7 Measurement pilot skill (MAT7-T2-MG-W3) and its micro-skills are seeded before provisioning.",
        )
        parser.add_argument(
            "--json",
            action="store_true",
            help="Emit machine-readable JSON summary.",
        )

    def handle(self, *args, **options):
        apply = bool(options["apply"])
        showcase_username = (options["showcase_teacher"] or "").strip()
        all_active = bool(options["all_active_classes"])
        upgrade_existing = bool(options["upgrade_existing"])
        include_measurement_pilot = bool(options["include_measurement_pilot"])
        as_json = bool(options["json"])

        report = {
            "mode": "apply" if apply else "dry_run",
            "shared_quests": {},
            "showcase_teacher": None,
            "showcase_classes": [],
            "other_classes": [],
        }

        def _execute():
            if include_measurement_pilot:
                report["measurement_pilot_skill"] = ensure_grade7_measurement_pilot_skill(apply=apply)
            report["shared_quests"] = ensure_shared_deped_quests(apply=apply)
            processed_class_ids = set()

            if showcase_username:
                teacher = SinagUser.objects.filter(
                    username=showcase_username,
                    role=SinagUser.ROLE_TEACHER,
                ).first()
                if teacher is None:
                    raise CommandError(f"Teacher username {showcase_username!r} not found.")

                updated_grades = False
                if teacher.assigned_grade_levels and sorted(set(teacher.assigned_grade_levels)) != [7, 8, 9, 10]:
                    updated_grades = True
                    if apply:
                        teacher.assigned_grade_levels = [7, 8, 9, 10]
                        teacher.save(update_fields=["assigned_grade_levels"])

                report["showcase_teacher"] = {
                    "username": teacher.username,
                    "assigned_grades_expanded": updated_grades,
                }

                for grade in (7, 8, 9, 10):
                    existing_classes = list(
                        Class.objects.filter(teacher=teacher, grade_level=grade).order_by("name")
                    )
                    if existing_classes:
                        for classroom in existing_classes:
                            processed_class_ids.add(classroom.id)
                            unlocked_terms = []
                            for term_num in (1, 2, 3):
                                lock_field = f"term{term_num}_locked"
                                if getattr(classroom, lock_field):
                                    unlocked_terms.append(term_num)
                                    if apply:
                                        setattr(classroom, lock_field, False)
                            if unlocked_terms and apply:
                                classroom.save(
                                    update_fields=[f"term{t}_locked" for t in unlocked_terms]
                                )
                            cls_summary = provision_starter_modules_for_class(
                                classroom,
                                clean_empty_placeholders=True,
                                upgrade_existing=upgrade_existing,
                                include_measurement_pilot=include_measurement_pilot,
                                apply=apply,
                            )
                            cls_summary["created_class"] = False
                            cls_summary["invite_code"] = classroom.invite_code
                            cls_summary["unlocked_terms"] = unlocked_terms
                            report["showcase_classes"].append(cls_summary)
                    else:
                        new_name = DEFAULT_SHOWCASE_CLASS_NAMES[grade]
                        if apply:
                            classroom = Class.objects.create(
                                teacher=teacher,
                                name=new_name,
                                grade_level=grade,
                                invite_code=_unique_invite_code(),
                                term1_locked=False,
                                term2_locked=False,
                                term3_locked=False,
                            )
                            processed_class_ids.add(classroom.id)
                            cls_summary = provision_starter_modules_for_class(
                                classroom,
                                clean_empty_placeholders=True,
                                upgrade_existing=upgrade_existing,
                                include_measurement_pilot=include_measurement_pilot,
                                apply=True,
                            )
                            cls_summary["created_class"] = True
                            cls_summary["invite_code"] = classroom.invite_code
                            cls_summary["unlocked_terms"] = [1, 2, 3]
                            report["showcase_classes"].append(cls_summary)
                        else:
                            report["showcase_classes"].append(
                                {
                                    "class_id": "pending",
                                    "class_name": new_name,
                                    "grade_level": grade,
                                    "created_class": True,
                                    "invite_code": "PENDING",
                                    "unlocked_terms": [1, 2, 3],
                                    "modules_created": ["(3 official DepEd starter modules)"],
                                    "modules_updated": [],
                                    "items_created": 9,
                                    "quests_populated": 3,
                                    "empty_placeholders_removed": [],
                                }
                            )

            if all_active:
                other_qs = (
                    Class.objects.exclude(id__in=processed_class_ids)
                    .exclude(name__in=SYNTHETIC_TEST_CLASS_NAMES)
                    .exclude(teacher__username="master_teacher")
                    .select_related("teacher")
                    .order_by("grade_level", "name")
                )
                for classroom in other_qs:
                    cls_summary = provision_starter_modules_for_class(
                        classroom,
                        clean_empty_placeholders=False,
                        upgrade_existing=upgrade_existing,
                        include_measurement_pilot=include_measurement_pilot,
                        apply=apply,
                    )
                    report["other_classes"].append(cls_summary)

        if apply:
            with transaction.atomic():
                _execute()
        else:
            _execute()

        if as_json:
            self.stdout.write(json.dumps(report, indent=2))
            return

        mode_banner = "APPLIED" if apply else "DRY RUN (pass --apply to persist)"
        self.stdout.write(f"[INFO] DepEd Starter Module Provisioning [{mode_banner}]")
        sq = report["shared_quests"]
        self.stdout.write(
            f"[OK] Shared Homework Quests: created={len(sq['created'])}, "
            f"upgraded={len(sq['upgraded'])}, preserved={len(sq['preserved'])}, "
            f"unshared_empty={len(sq['unshared_empty'])}"
        )
        for cls in report["showcase_classes"]:
            action_tag = "NEW CLASS" if cls["created_class"] else "EXISTING CLASS"
            self.stdout.write(
                f"[OK] Showcase [{action_tag}] G{cls['grade_level']} '{cls['class_name']}' "
                f"(code={cls['invite_code']}): modules_created={len(cls['modules_created'])}, "
                f"items_created={cls['items_created']}, quests_populated={cls['quests_populated']}, "
                f"cleaned_empty={cls['empty_placeholders_removed']}"
            )
        for cls in report["other_classes"]:
            self.stdout.write(
                f"[OK] Active Class G{cls['grade_level']} '{cls['class_name']}': "
                f"modules_created={len(cls['modules_created'])}, items_created={cls['items_created']}"
            )
        self.stdout.write("[DONE] DepEd starter module provisioning finished.")
