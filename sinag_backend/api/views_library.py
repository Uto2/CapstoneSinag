"""Student Module Library API — Grade-filtered, Curriculum-ordered, PDF-first.

Implements:
- GET  /api/v1/library/modules/
- GET  /api/v1/library/modules/<str:identifier>/
- GET  /api/v1/library/modules/<str:identifier>/pdf-link/
- POST /api/v1/library/modules/<str:identifier>/reading-progress/
- GET  /api/v1/library/pdf/open/?token=...&download=0|1

Design guarantees:
1. Only inventory-listed lessons from `curriculum_inventory.py` appear.
2. Visibility is determined by the student's grade (`sinag_grade`), while the
   source document's original grade and quarter remain visible as attribution.
3. Order strictly follows the explicit curriculum sequence
   (Grade -> Term -> Week range -> Competency -> Related module), with
   unmatched entries flagged `placement_status="needs_review"`.
4. Quizzes, polls, activity cards, and quiz completion requirements are omitted
   from library responses without deleting or altering any quiz records.
5. Reading progress is tracked in `LessonReadingProgress`, separate from quiz
   completion, and opening a PDF never auto-marks it as finished.
"""
import re
from uuid import UUID

from django.core import signing
from django.http import FileResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.clickjacking import xframe_options_exempt
from rest_framework import permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from sinag_core.curriculum_inventory import (
    get_library_inventory_entries,
    get_library_inventory_entry,
)
from sinag_core.curriculum_sequence import TERM_LABELS
from sinag_core.learning_materials import (
    VERIFIED_PDF_DOCUMENTS,
    verify_document_file,
)
from sinag_core.models import (
    Enrollment,
    LessonItem,
    LessonItemProgress,
    LessonModule,
    LessonReadingProgress,
    SinagUser,
    Skill,
)
from .access import require_class_access, require_status
from .availability import (
    ModuleAvailabilityContext,
    learning_status,
    module_status,
    result as avail_result,
)

PDF_TOKEN_SALT = "sinag-library-pdf-material"
PDF_TOKEN_MAX_AGE = 3600  # 1 hour reading/download lease


def _poll_options(item):
    """Return stable, student-safe option ids and labels for a formative poll."""
    raw_options = (item.content or {}).get("options") or []
    options = []
    for index, option in enumerate(raw_options):
        if isinstance(option, dict):
            option_id = str(option.get("id") or f"opt_{index}")
            label = option.get("label") or option.get("text") or option.get("value") or option_id
        else:
            option_id = f"opt_{index}"
            label = option
        options.append({"id": option_id, "label": str(label)})
    return options


def _resolve_student_enrollment(user):
    """Return the active Enrollment for a student and verify school/class scope."""
    if user.role != SinagUser.ROLE_STUDENT:
        raise PermissionDenied("Only students can access the student Module Library.")
    enrollment = (
        Enrollment.objects.filter(student=user)
        .select_related("enrolled_class__teacher")
        .order_by("-enrolled_at")
        .first()
    )
    if not enrollment:
        return None
    require_class_access(user, enrollment.enrolled_class, enrollment=enrollment)
    return enrollment


def _class_module_map(classroom):
    """Map inventory package_id -> LessonModule for a class in 2 lightweight queries."""
    from django.db.models.fields.json import KeyTextTransform

    modules = {
        mod.pk: mod
        for mod in LessonModule.objects.filter(class_ref=classroom).select_related(
            "skill", "prerequisite", "class_ref__teacher"
        )
    }
    if not modules:
        return {}, {}
    by_package = {}
    by_module_id = {}
    for mod_id, meta_pkg, content_pkg in (
        LessonItem.objects.filter(module_id__in=modules.keys())
        .annotate(
            meta_pkg=KeyTextTransform("starter_package_id", "generation_metadata"),
            content_pkg=KeyTextTransform("package_id", "content"),
        )
        .values_list("module_id", "meta_pkg", "content_pkg")
    ):
        if str(mod_id) in by_module_id:
            continue
        candidate = meta_pkg or content_pkg
        if candidate:
            pkg_id = str(candidate)
            mod = modules[mod_id]
            by_package[pkg_id] = mod
            by_module_id[str(mod.pk)] = (pkg_id, mod)
    return by_package, by_module_id


def _library_availability_context(user, classroom, *, include_package_map=True, include_quests=False):
    """Build bulk ModuleAvailabilityContext and optional package_id -> LessonModule map."""
    from django.db.models import Prefetch
    from django.db.models.fields.json import KeyTextTransform

    item_qs = LessonItem.objects.only(
        "id", "module_id", "status", "type", "ai_generated", "quest_id",
        *(("title", "order", "created_at", "quest__id", "quest__name", "quest__content_origin") if include_quests else ()),
    )
    if include_quests:
        item_qs = item_qs.select_related("quest")

    all_modules = list(
        LessonModule.objects.filter(class_ref=classroom)
        .select_related("skill", "prerequisite", "class_ref__teacher")
        .prefetch_related(Prefetch("items", queryset=item_qs))
    )
    completed_item_ids = set(
        LessonItemProgress.objects.filter(
            student=user, item__module__class_ref=classroom
        ).values_list("item_id", flat=True)
    )
    context = ModuleAvailabilityContext(
        user, classroom, all_modules, completed_item_ids, scope=avail_result()
    )
    mod_by_id = {m.pk: m for m in all_modules}
    by_package = {}
    if include_package_map and mod_by_id:
        seen_mods = set()
        for mod_id, meta_pkg, content_pkg in (
            LessonItem.objects.filter(module_id__in=mod_by_id.keys())
            .annotate(
                meta_pkg=KeyTextTransform("starter_package_id", "generation_metadata"),
                content_pkg=KeyTextTransform("package_id", "content"),
            )
            .values_list("module_id", "meta_pkg", "content_pkg")
        ):
            if mod_id in seen_mods:
                continue
            candidate = meta_pkg or content_pkg
            if candidate:
                seen_mods.add(mod_id)
                by_package[str(candidate)] = mod_by_id[mod_id]
    skills_by_code = {
        (sk.deped_code or "").strip().upper(): sk
        for sk in context.topics
        if sk.deped_code
    }
    return context, by_package, skills_by_code


def _library_entry_availability(user, classroom, entry, mod, *, context=None, skills_by_code=None):
    """Enforce teacher term/module locks and topic progression locks for a library module."""
    if mod is not None and mod.class_ref_id == classroom.pk:
        mod.class_ref = classroom
        return module_status(user, mod, context)
    term_num = entry.get("sinag_term")
    if term_num in (1, 2, 3) and getattr(classroom, f"term{term_num}_locked", False):
        return avail_result(
            "term_locked",
            "Your teacher has not released this term.",
            "Wait for the term release or ask your teacher for access.",
        )
    code = (entry.get("deped_code") or "").strip().upper()
    skill = None
    if code:
        if skills_by_code is not None:
            skill = skills_by_code.get(code)
        else:
            skill = Skill.objects.filter(
                grade_level=classroom.grade_level, deped_code__iexact=code
            ).first()
    if skill is not None:
        return learning_status(user, classroom, skill, context=context)
    return avail_result()


def _serialize_reading_progress(record, pdf_info):
    total_pages = int(pdf_info.get("page_count") or 0)
    default_start = int(pdf_info.get("start_page") or 1)
    if record is None:
        return {
            "last_page": default_start,
            "max_page_reached": default_start,
            "total_pages": total_pages,
            "is_read": False,
            "read_completed_at": None,
            "last_opened_at": None,
            "has_started": False,
        }
    resolved_total = total_pages or int(record.total_pages or 0)
    return {
        "last_page": int(record.last_page or default_start),
        "max_page_reached": int(record.max_page_reached or record.last_page or default_start),
        "total_pages": resolved_total,
        "is_read": bool(record.is_read),
        "read_completed_at": record.read_completed_at.isoformat() if record.read_completed_at else None,
        "last_opened_at": record.last_opened_at.isoformat() if record.last_opened_at else None,
        "has_started": True,
    }


def _signed_pdf_urls(request, user, entry):
    pdf = entry.get("pdf") or {}
    if not pdf.get("available") or not pdf.get("document_id"):
        return None, None
    token = signing.dumps(
        {
            "user": str(user.pk),
            "package_id": entry["package_id"],
            "document_id": pdf["document_id"],
            "grade": entry["sinag_grade"],
        },
        salt=PDF_TOKEN_SALT,
    )
    base = request.build_absolute_uri("/api/v1/library/pdf/open/")
    return f"{base}?token={token}", f"{base}?token={token}&download=1"


def _resolve_identifier(identifier, classroom):
    """Resolve either an inventory `package_id` or a `LessonModule` UUID."""
    by_pkg, by_mod_id = _class_module_map(classroom)
    # 1. Direct inventory package_id lookup
    entry = get_library_inventory_entry(identifier)
    if entry is not None:
        mod = by_pkg.get(entry["package_id"])
        return entry, mod
    # 2. UUID lookup against student's class modules
    try:
        uid = str(UUID(str(identifier)))
    except (ValueError, TypeError, AttributeError):
        return None, None
    if uid in by_mod_id:
        pkg_id, mod = by_mod_id[uid]
        entry = get_library_inventory_entry(pkg_id)
        return entry, mod
    # Check if module exists in another class/grade (so we can return 403 vs 404 cleanly)
    other_mod = (
        LessonModule.objects.filter(pk=uid)
        .select_related("skill", "class_ref")
        .prefetch_related("items")
        .first()
    )
    if other_mod:
        for item in other_mod.items.all():
            candidate = (item.generation_metadata or {}).get("starter_package_id") or (
                item.content or {}
            ).get("package_id")
            if candidate:
                entry = get_library_inventory_entry(str(candidate))
                if entry is not None:
                    return entry, other_mod
    return None, None


def _enrich_entry(entry, mod, reading_record, *, availability=None, request=None, user=None, include_pdf_urls=False):
    avail = availability if availability is not None else avail_result()
    locked = not avail.get("available", True)
    payload = {
        "package_id": entry["package_id"],
        "module_id": str(mod.pk) if mod else None,
        "deped_code": entry["deped_code"],
        "title": entry["title"],
        "topic": entry["topic"],
        "competency": entry["competency"],
        "slot_number": entry["slot_number"],
        "sinag_grade": entry["sinag_grade"],
        "sinag_term": entry["sinag_term"],
        "term_label": entry["term_label"],
        "week_start": entry["week_start"],
        "week_end": entry["week_end"],
        "week_label": entry["week_label"],
        "competency_order": entry["competency_order"],
        "related_module_order": entry["related_module_order"],
        "domain": entry["domain"],
        "placement_status": entry["placement_status"],
        "placement_review_note": entry["placement_review_note"],
        "material_label": entry["material_label"],
        "attribution": dict(entry["attribution"]),
        "pdf": dict(entry["pdf"]),
        "reading_progress": _serialize_reading_progress(reading_record, entry["pdf"]),
        "is_locked": locked,
        "lock_reason": avail.get("code"),
        "availability": avail,
    }
    if include_pdf_urls and not locked and request is not None and user is not None:
        view_url, download_url = _signed_pdf_urls(request, user, entry)
        payload["pdf"]["view_url"] = view_url
        payload["pdf"]["download_url"] = download_url
    return payload


class StudentModuleLibraryView(APIView):
    """GET /api/v1/library/modules/

    Returns all published inventory-listed modules for the signed-in student's
    grade across First Term, Second Term, and Third Term, strictly ordered by
    the explicit curriculum sequence.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        enrollment = _resolve_student_enrollment(request.user)
        if not enrollment:
            return Response(
                {"error": "You are not enrolled in any class."},
                status=status.HTTP_404_NOT_FOUND,
            )

        classroom = enrollment.enrolled_class
        grade_level = classroom.grade_level
        term_param = request.query_params.get("term")
        term_filter = None
        if term_param in ("1", "2", "3"):
            term_filter = int(term_param)

        inventory_entries = get_library_inventory_entries(
            grade_level=grade_level,
            term_number=term_filter,
            published_only=True,
        )
        availability_context, by_package, skills_by_code = _library_availability_context(
            request.user, classroom
        )

        progress_map = {
            row.package_id: row
            for row in LessonReadingProgress.objects.filter(
                student=request.user,
                package_id__in=[entry["package_id"] for entry in inventory_entries],
            )
        }

        modules_payload = []
        term_counts = {1: 0, 2: 0, 3: 0}
        for entry in inventory_entries:
            mod = by_package.get(entry["package_id"])
            # Respect explicit teacher unpublish if a class module exists for this inventory entry.
            if mod is not None and not mod.is_published:
                continue
            avail = _library_entry_availability(
                request.user,
                classroom,
                entry,
                mod,
                context=availability_context,
                skills_by_code=skills_by_code,
            )
            term_counts[entry["sinag_term"]] = term_counts.get(entry["sinag_term"], 0) + 1
            modules_payload.append(
                _enrich_entry(
                    entry,
                    mod,
                    progress_map.get(entry["package_id"]),
                    availability=avail,
                )
            )

        # If filtered to one term, compute full grade term counts for the tab bar
        if term_filter is not None:
            all_grade = get_library_inventory_entries(grade_level=grade_level, published_only=True)
            term_counts = {1: 0, 2: 0, 3: 0}
            for entry in all_grade:
                mod = by_package.get(entry["package_id"])
                if mod is not None and not mod.is_published:
                    continue
                term_counts[entry["sinag_term"]] += 1

        read_count = sum(1 for m in modules_payload if m["reading_progress"]["is_read"])
        pdf_available_count = sum(1 for m in modules_payload if m["pdf"]["available"])

        return Response(
            {
                "class_id": str(classroom.pk),
                "class_name": classroom.name,
                "grade_level": grade_level,
                "subject": "Mathematics",
                "terms": [
                    {
                        "term_number": t,
                        "label": TERM_LABELS[t],
                        "module_count": term_counts.get(t, 0),
                        "is_locked": bool(getattr(classroom, f"term{t}_locked", False))
                        or any(
                            not availability_context.topic_quiz_progress.get(str(topic.pk), {}).get(
                                "completes_progression"
                            )
                            and str(topic.pk) not in availability_context.unlocked_topics
                            for topic in availability_context.topics
                            if topic.term_number < t
                        ),
                    }
                    for t in (1, 2, 3)
                ],
                "total_modules": len(modules_payload),
                "read_modules": read_count,
                "pdf_available_modules": pdf_available_count,
                "modules": modules_payload,
            }
        )


def _bulk_attempt_scores(user_id, finalized_attempts):
    """Compute (correct, total, ratio, score_percent) for many finalized attempts in 1 SQL query."""
    from sinag_core.models import Interaction

    if not finalized_attempts:
        return {}
    by_attempt_id = {att.pk: att for att in finalized_attempts}
    first_by_attempt_step = {}
    rows = (
        Interaction.objects.filter(
            attempt_id__in=by_attempt_id.keys(),
            user_id=user_id,
        )
        .exclude(evidence_exclusion_reason="revoked_content")
        .order_by("attempt_id", "submission_index", "timestamp", "pk")
        .values_list("attempt_id", "step_id", "is_correct")
    )
    for aid, sid, is_correct in rows:
        sid_str = str(sid)
        step_map = first_by_attempt_step.setdefault(aid, {})
        if sid_str not in step_map:
            step_map[sid_str] = bool(is_correct)

    scores = {}
    for aid, att in by_attempt_id.items():
        valid_steps = {str(s) for s in (att.step_ids or [])}
        step_to_problem = {
            str(row["id"]): str(row.get("problem_id") or row["id"])
            for row in (att.content_snapshot or [])
            if isinstance(row, dict) and row.get("id")
        }
        raw_steps = first_by_attempt_step.get(aid) or {}
        problem_outcomes = {}
        for sid_str, is_correct in raw_steps.items():
            if valid_steps and sid_str not in valid_steps:
                continue
            pid = step_to_problem.get(sid_str, sid_str)
            problem_outcomes[pid] = problem_outcomes.get(pid, True) and is_correct
        total = len(problem_outcomes)
        if not total:
            scores[aid] = (0, 0, None, None)
            continue
        correct = sum(1 for ok in problem_outcomes.values() if ok)
        ratio = correct / total
        scores[aid] = (correct, total, ratio, round(ratio * 100.0, 1))
    return scores


class StudentLibraryQuizzesView(APIView):
    """GET /api/v1/library/quizzes/

    Returns all Teacher-Made Quizzes (with nested per-quiz remedials) and
    Predefined DepEd Quizzes grouped under their curriculum Term -> Topic card,
    with full topic/term/teacher lock enforcement in bounded bulk SQL queries.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.db.models import Count
        from sinag_core.curriculum_sequence import get_skill_curriculum_placement
        from sinag_core.models import (
            AIDraftJob,
            LessonReviewQueue,
            Problem,
            QuestAssignment,
            QuestAttempt,
            RemediationPlan,
            UserMastery,
        )
        from .quiz_remediation import (
            KIND as QUIZ_REM_KIND,
            compute_remedial_display_state,
        )

        enrollment = _resolve_student_enrollment(request.user)
        if not enrollment:
            return Response(
                {"error": "You are not enrolled in any class."},
                status=status.HTTP_404_NOT_FOUND,
            )

        classroom = enrollment.enrolled_class
        user = request.user
        availability_context, _, _ = _library_availability_context(
            user, classroom, include_package_map=False, include_quests=True
        )
        topics = list(availability_context.topics)
        skill_ids = [t.pk for t in topics]
        skill_id_set = set(skill_ids)

        # 1. Fetch Teacher Quizzes (active class-wide + withdrawn quizzes the student finalized)
        tq_assignments = list(
            QuestAssignment.objects.filter(
                class_ref=classroom,
                target_student__isnull=True,
                quest__content_origin="teacher_quiz",
                quest__quiz_status="published",
                quest__skill_id__in=skill_ids,
            )
            .select_related("quest")
            .order_by("assigned_at", "pk")
        ) if skill_ids else []

        # 2. Reuse prefetched published module quizzes (teacher AI module quizzes + predefined DepEd quizzes)
        excluded_tq = availability_context.excluded_teacher_quest_ids
        teacher_module_items = []
        predefined_items = []
        published_mods = sorted(
            (
                m
                for m in availability_context.modules.values()
                if m.is_published and m.skill_id in skill_id_set
            ),
            key=lambda m: (m.order, str(m.pk)),
        )
        for mod in published_mods:
            for item in sorted(mod.items.all(), key=lambda i: (i.order, i.created_at)):
                if (
                    item.status == "published"
                    and item.type == "activity"
                    and item.quest_id
                    and item.quest
                    and item.quest.content_origin != "teacher_quiz"
                ):
                    item._cached_skill_id = mod.skill_id
                    if item.ai_generated or item.quest_id in excluded_tq:
                        teacher_module_items.append(item)
                    else:
                        predefined_items.append(item)

        # 3. Bulk problem counts for all quizzes in 1 query
        all_quest_ids = (
            {a.quest_id for a in tq_assignments}
            | {item.quest_id for item in teacher_module_items if item.quest_id}
            | {item.quest_id for item in predefined_items if item.quest_id}
        )
        problem_counts = (
            dict(
                Problem.objects.filter(quest_id__in=all_quest_ids)
                .values_list("quest_id")
                .annotate(c=Count("id"))
            )
            if all_quest_ids
            else {}
        )

        # 4. Bulk student attempts for teacher quizzes & predefined items
        tq_assignment_ids = [a.pk for a in tq_assignments]
        tq_attempts = (
            list(
                QuestAttempt.objects.filter(
                    student=user,
                    class_ref=classroom,
                    assignment_id__in=tq_assignment_ids,
                )
                .exclude(state="cancelled")
                .order_by("-started_at", "-pk")
            )
            if tq_assignment_ids
            else []
        )
        tq_attempt_by_assignment = {}
        for att in tq_attempts:
            prev = tq_attempt_by_assignment.get(att.assignment_id)
            if prev is None or (prev.state != "finalized" and att.state == "finalized"):
                tq_attempt_by_assignment[att.assignment_id] = att

        predef_item_ids = [item.pk for item in predefined_items] + [item.pk for item in teacher_module_items]
        predef_attempts = (
            list(
                QuestAttempt.objects.filter(
                    student=user,
                    class_ref=classroom,
                    item_id__in=predef_item_ids,
                    mode="assessment",
                )
                .exclude(state="cancelled")
                .order_by("-started_at", "-pk")
            )
            if predef_item_ids
            else []
        )
        predef_attempt_by_item = {}
        for att in predef_attempts:
            prev = predef_attempt_by_item.get(att.item_id)
            if prev is None or (prev.state != "finalized" and att.state == "finalized"):
                predef_attempt_by_item[att.item_id] = att

        # 5. Bulk per-quiz remedials for finalized teacher quiz attempts
        finalized_tq_attempts = [
            att
            for att in tq_attempt_by_assignment.values()
            if att.state == "finalized" and att.completed_at
        ]
        finalized_tq_ids = [att.pk for att in finalized_tq_attempts]

        plans = (
            list(
                RemediationPlan.objects.filter(
                    source_attempt_id__in=finalized_tq_ids,
                    origin="quiz_failure",
                    micro_skill__isnull=True,
                ).select_related(
                    "source_attempt__student",
                    "skill",
                    "followup_assignment__quest",
                    "followup_attempt",
                )
            )
            if finalized_tq_ids
            else []
        )

        # Collect all finalized attempts (teacher quizzes, predefined quizzes, completed remedials)
        all_finalized_attempts = list(finalized_tq_attempts)
        all_finalized_attempts.extend(
            att
            for att in predef_attempt_by_item.values()
            if att.state == "finalized" and att.completed_at
        )
        for plan in plans:
            if (
                plan.followup_attempt
                and plan.followup_attempt.state == "finalized"
                and plan.followup_attempt.completed_at
            ):
                all_finalized_attempts.append(plan.followup_attempt)
        score_map = _bulk_attempt_scores(user.pk, all_finalized_attempts)

        remedials_by_source_attempt = {}
        if plans:
            jobs_by_attempt = {
                j.source_attempt_id: j
                for j in AIDraftJob.objects.filter(
                    source_attempt_id__in=finalized_tq_ids,
                    kind=QUIZ_REM_KIND,
                )
            }
            plan_ids = [p.pk for p in plans]
            queue_status_by_plan = {}
            for rem_id, q_status in (
                LessonReviewQueue.objects.filter(
                    template__remediation_id__in=plan_ids,
                    template__purpose="followup",
                )
                .order_by("-created_at", "-pk")
                .values_list("template__remediation_id", "status")
            ):
                if rem_id not in queue_status_by_plan:
                    queue_status_by_plan[rem_id] = q_status

            mastery_by_skill = {
                m.skill_id: m
                for m in UserMastery.objects.filter(
                    user=user, skill_id__in={p.skill_id for p in plans}
                )
            }
            weak_kcs_by_skill = {}
            from .mastery import weak_knowledge_components
            for plan in plans:
                needs_kcs = bool(
                    plan.released_at
                    and plan.followup_assignment_id
                    and not (
                        plan.followup_attempt
                        and plan.followup_attempt.state == "finalized"
                        and plan.followup_attempt.completed_at
                    )
                )
                if needs_kcs and plan.skill_id not in weak_kcs_by_skill:
                    weak_kcs_by_skill[plan.skill_id] = weak_knowledge_components(user, plan.skill)
                display = compute_remedial_display_state(
                    plan,
                    student_mastery=mastery_by_skill.get(plan.skill_id),
                    weak_kcs=weak_kcs_by_skill.get(plan.skill_id, []),
                    job=jobs_by_attempt.get(plan.source_attempt_id),
                    latest_queue_status=queue_status_by_plan.get(plan.pk, ""),
                    score_breakdown=score_map.get(plan.followup_attempt_id),
                )
                remedials_by_source_attempt[plan.source_attempt_id] = display

        # 6. Group quizzes under their curriculum topic
        tq_by_skill = {}
        for assignment in tq_assignments:
            tq_by_skill.setdefault(assignment.quest.skill_id, []).append(assignment)

        teacher_mod_by_skill = {}
        for item in teacher_module_items:
            teacher_mod_by_skill.setdefault(item._cached_skill_id, []).append(item)

        predef_by_skill = {}
        for item in predefined_items:
            predef_by_skill.setdefault(item._cached_skill_id, []).append(item)

        from .school_skills import effective_skill_placement
        term_quiz_counts = {1: 0, 2: 0, 3: 0}
        topics_payload = []
        for topic in topics:
            avail = learning_status(user, classroom, topic, context=availability_context)
            is_locked = not avail.get("available", True)
            bow = effective_skill_placement(topic)

            quizzes = []
            # Teacher-made quizzes first (contribute to progression & have per-quiz remedials)
            for assignment in tq_by_skill.get(topic.pk, []):
                att = tq_attempt_by_assignment.get(assignment.pk)
                is_withdrawn = not assignment.is_active
                if is_withdrawn and not (att and att.state == "finalized" and att.completed_at):
                    continue
                quest = assignment.quest
                passing_pct = int(getattr(quest, "passing_score_percent", 70) or 70)
                if att and att.state == "finalized" and att.completed_at:
                    status_str = "completed"
                    correct, total, _, score_pct = score_map.get(att.pk, (0, 0, None, None))
                    passed = (score_pct >= passing_pct) if score_pct is not None else None
                    remedial_obj = remedials_by_source_attempt.get(att.pk)
                elif att and not att.completed_at:
                    status_str = "in_progress"
                    correct = total = score_pct = passed = None
                    remedial_obj = None
                else:
                    status_str = "not_started"
                    correct = total = score_pct = passed = None
                    remedial_obj = None

                quizzes.append(
                    {
                        "kind": "teacher_quiz",
                        "id": str(quest.pk),
                        "quest_id": str(quest.pk),
                        "assignment_id": str(assignment.pk),
                        "module_id": None,
                        "name": quest.name,
                        "problem_count": int(problem_counts.get(quest.pk, 0)),
                        "passing_score_percent": passing_pct,
                        "withdrawn": is_withdrawn,
                        "status": status_str,
                        "attempt_id": str(att.pk) if att else None,
                        "score_correct": correct,
                        "score_total": total,
                        "score_percent": score_pct,
                        "passed": passed,
                        "remedial": remedial_obj,
                    }
                )

            # Teacher AI module quizzes (published inside a module) right alongside Studio Teacher Quizzes
            for item in teacher_mod_by_skill.get(topic.pk, []):
                quest = item.quest
                att = predef_attempt_by_item.get(item.pk)
                if att and att.state == "finalized" and att.completed_at:
                    status_str = "completed"
                    correct, total, _, score_pct = score_map.get(att.pk, (0, 0, None, None))
                elif att and not att.completed_at:
                    status_str = "in_progress"
                    correct = total = score_pct = None
                else:
                    status_str = "not_started"
                    correct = total = score_pct = None

                quizzes.append(
                    {
                        "kind": "teacher_quiz",
                        "id": str(item.pk),
                        "quest_id": str(quest.pk),
                        "assignment_id": None,
                        "module_id": str(item.module_id),
                        "name": (item.title or quest.name or "").strip(),
                        "problem_count": int(problem_counts.get(quest.pk, 0)),
                        "passing_score_percent": None,
                        "withdrawn": False,
                        "status": status_str,
                        "attempt_id": str(att.pk) if att else None,
                        "score_correct": correct,
                        "score_total": total,
                        "score_percent": score_pct,
                        "passed": None,
                        "remedial": None,
                    }
                )

            # Predefined DepEd quizzes underneath the same topic
            for item in predef_by_skill.get(topic.pk, []):
                quest = item.quest
                att = predef_attempt_by_item.get(item.pk)
                if att and att.state == "finalized" and att.completed_at:
                    status_str = "completed"
                    correct, total, _, score_pct = score_map.get(att.pk, (0, 0, None, None))
                elif att and not att.completed_at:
                    status_str = "in_progress"
                    correct = total = score_pct = None
                else:
                    status_str = "not_started"
                    correct = total = score_pct = None

                quizzes.append(
                    {
                        "kind": "predefined",
                        "id": str(item.pk),
                        "quest_id": str(quest.pk),
                        "assignment_id": None,
                        "module_id": str(item.module_id),
                        "name": (item.title or quest.name or "").strip(),
                        "problem_count": int(problem_counts.get(quest.pk, 0)),
                        "passing_score_percent": None,
                        "withdrawn": False,
                        "status": status_str,
                        "attempt_id": str(att.pk) if att else None,
                        "score_correct": correct,
                        "score_total": total,
                        "score_percent": score_pct,
                        "passed": None,
                        "remedial": None,
                    }
                )

            if not quizzes:
                continue

            term_num = int(topic.term_number or 1)
            if term_num in term_quiz_counts:
                term_quiz_counts[term_num] += len(quizzes)

            display_name = (
                bow.get("display_title") or topic.name or ""
            ).strip()
            topics_payload.append(
                {
                    "skill_id": str(topic.pk),
                    "deped_code": topic.deped_code or "",
                    "topic_name": topic.name,
                    "display_name": display_name,
                    "term_number": term_num,
                    "term_label": TERM_LABELS.get(term_num, f"Term {term_num}"),
                    "week_label": bow.get("week_label") or "",
                    "week_start": bow.get("week_start"),
                    "domain": bow.get("domain") or topic.domain or "",
                    "is_locked": is_locked,
                    "lock_reason": avail.get("code"),
                    "availability": avail,
                    "quizzes": quizzes,
                }
            )

        return Response(
            {
                "class_id": str(classroom.pk),
                "class_name": classroom.name,
                "grade_level": classroom.grade_level,
                "terms": [
                    {
                        "term_number": t,
                        "label": TERM_LABELS[t],
                        "quiz_count": term_quiz_counts.get(t, 0),
                        "is_locked": bool(getattr(classroom, f"term{t}_locked", False))
                        or (
                            not any(
                                str(topic.pk) in availability_context.unlocked_topics
                                for topic in availability_context.topics
                                if topic.term_number == t
                            )
                            and any(
                                not availability_context.topic_quiz_progress.get(
                                    str(topic.pk), {}
                                ).get("completes_progression")
                                for topic in availability_context.topics
                                if topic.term_number < t
                            )
                        ),
                    }
                    for t in (1, 2, 3)
                ],
                "total_quizzes": sum(term_quiz_counts.values()),
                "topics": topics_payload,
            }
        )


class StudentLibraryPollsView(APIView):
    """GET /api/v1/library/polls/

    Lists published formative polls for the student's class. Polls deliberately
    live in their own Library section and are never returned as quizzes.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        enrollment = _resolve_student_enrollment(request.user)
        if not enrollment:
            return Response(
                {"error": "You are not enrolled in any class."},
                status=status.HTTP_404_NOT_FOUND,
            )

        classroom = enrollment.enrolled_class
        polls = list(
            LessonItem.objects.filter(
                module__class_ref=classroom,
                module__is_published=True,
                type="poll",
                status="published",
            )
            .select_related("module__skill")
            .order_by("module__order", "order", "created_at")
        )
        progress = {
            row.item_id: row
            for row in LessonItemProgress.objects.filter(
                student=request.user,
                item_id__in=[poll.pk for poll in polls],
            )
        }

        payload = []
        for poll in polls:
            record = progress.get(poll.pk)
            content = poll.content or {}
            skill = poll.module.skill
            payload.append(
                {
                    "id": str(poll.pk),
                    "title": poll.title,
                    "question": str(content.get("question") or content.get("prompt") or poll.title),
                    "options": _poll_options(poll),
                    "module_id": str(poll.module_id),
                    "module_title": poll.module.title,
                    "term_number": int(getattr(skill, "term_number", 1) or 1),
                    "answered": bool(record and record.poll_choice),
                    "your_choice": record.poll_choice if record else None,
                    "created_at": poll.created_at.isoformat(),
                }
            )

        return Response(
            {
                "class_id": str(classroom.pk),
                "class_name": classroom.name,
                "polls": payload,
                "total_polls": len(payload),
                "answered_polls": sum(1 for poll in payload if poll["answered"]),
            }
        )


class StudentLibraryModuleDetailView(APIView):
    """GET /api/v1/library/modules/<str:identifier>/

    Returns Lesson Overview metadata, DepEd attribution, verified PDF reader URLs,
    and saved reading progress. Quizzes, polls, and lecture notes are never exposed here.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, identifier):
        enrollment = _resolve_student_enrollment(request.user)
        if not enrollment:
            return Response(
                {"error": "You are not enrolled in any class."},
                status=status.HTTP_404_NOT_FOUND,
            )

        classroom = enrollment.enrolled_class
        entry, mod = _resolve_identifier(identifier, classroom)
        if entry is None:
            return Response(
                {"error": "This lesson is not in the Module Library inventory."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if entry["sinag_grade"] != classroom.grade_level:
            raise PermissionDenied(
                f"This module belongs to Grade {entry['sinag_grade']} and is not part of your Grade {classroom.grade_level} library."
            )

        if mod is not None and mod.class_ref_id == classroom.pk and not mod.is_published:
            raise PermissionDenied("This module is not currently published.")

        linked_mod = mod if (mod and mod.class_ref_id == classroom.pk) else None
        avail = _library_entry_availability(request.user, classroom, entry, linked_mod)
        require_status(avail)

        reading_record = LessonReadingProgress.objects.filter(
            student=request.user,
            package_id=entry["package_id"],
        ).first()

        return Response(
            _enrich_entry(
                entry,
                linked_mod,
                reading_record,
                availability=avail,
                request=request,
                user=request.user,
                include_pdf_urls=True,
            )
        )


class StudentLibraryPdfLinkView(APIView):
    """GET /api/v1/library/modules/<str:identifier>/pdf-link/

    Issues a fresh signed URL for inline viewing and offline downloading of the
    verified source PDF attached to an inventory lesson.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, identifier):
        enrollment = _resolve_student_enrollment(request.user)
        if not enrollment:
            return Response(
                {"error": "You are not enrolled in any class."},
                status=status.HTTP_404_NOT_FOUND,
            )

        classroom = enrollment.enrolled_class
        entry, mod = _resolve_identifier(identifier, classroom)
        if entry is None:
            return Response(
                {"error": "Lesson not found in inventory."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if entry["sinag_grade"] != classroom.grade_level:
            raise PermissionDenied("This learning material belongs to a different grade level.")
        if mod is not None and mod.class_ref_id == classroom.pk and not mod.is_published:
            raise PermissionDenied("This module is not currently published.")

        linked_mod = mod if (mod and mod.class_ref_id == classroom.pk) else None
        require_status(_library_entry_availability(request.user, classroom, entry, linked_mod))

        pdf = entry["pdf"]
        if not pdf.get("available"):
            return Response(
                {
                    "available": False,
                    "status_label": pdf["status_label"],
                    "detail": "PDF not yet available.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        view_url, download_url = _signed_pdf_urls(request, request.user, entry)
        doc = VERIFIED_PDF_DOCUMENTS.get(pdf["document_id"], {})
        return Response(
            {
                "available": True,
                "package_id": entry["package_id"],
                "document_id": pdf["document_id"],
                "filename": pdf["filename"],
                "page_count": pdf["page_count"],
                "start_page": pdf["start_page"],
                "end_page": pdf["end_page"],
                "size_bytes": pdf["size_bytes"],
                "sha256": doc.get("sha256"),
                "view_url": view_url,
                "download_url": download_url,
            }
        )


class StudentLibraryReadingProgressView(APIView):
    """POST /api/v1/library/modules/<str:identifier>/reading-progress/

    Saves the student's last-read page and (only when explicitly requested)
    marks the lesson as read. Opening a PDF never automatically marks it finished.
    """

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, identifier):
        enrollment = _resolve_student_enrollment(request.user)
        if not enrollment:
            return Response(
                {"error": "You are not enrolled in any class."},
                status=status.HTTP_404_NOT_FOUND,
            )

        classroom = enrollment.enrolled_class
        entry, mod = _resolve_identifier(identifier, classroom)
        if entry is None:
            return Response(
                {"error": "Lesson not found in inventory."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if entry["sinag_grade"] != classroom.grade_level:
            raise PermissionDenied("This learning material belongs to a different grade level.")
        if mod is not None and mod.class_ref_id == classroom.pk and not mod.is_published:
            raise PermissionDenied("This module is not currently published.")

        linked_mod = mod if (mod and mod.class_ref_id == classroom.pk) else None
        require_status(_library_entry_availability(request.user, classroom, entry, linked_mod))

        pdf = entry["pdf"]
        known_total = int(pdf.get("page_count") or 0)
        raw_total = request.data.get("total_pages")
        if raw_total is not None:
            try:
                parsed_total = int(raw_total)
                if parsed_total > 0 and known_total == 0:
                    known_total = parsed_total
            except (TypeError, ValueError):
                raise ValidationError({"total_pages": "Enter a valid page count."})

        raw_page = request.data.get("last_page")
        parsed_page = None
        if raw_page is not None:
            try:
                parsed_page = int(raw_page)
            except (TypeError, ValueError):
                raise ValidationError({"last_page": "Enter a valid page number."})
            if parsed_page < 1:
                parsed_page = 1
            if known_total > 0 and parsed_page > known_total:
                parsed_page = known_total

        explicit_is_read = request.data.get("is_read", None)
        if explicit_is_read is not None and not isinstance(explicit_is_read, bool):
            raise ValidationError({"is_read": "is_read must be a boolean."})

        linked_mod = mod if (mod and mod.class_ref_id == classroom.pk) else None
        record, _ = LessonReadingProgress.objects.get_or_create(
            student=request.user,
            package_id=entry["package_id"],
            defaults={
                "module": linked_mod,
                "last_page": parsed_page or int(pdf.get("start_page") or 1),
                "max_page_reached": parsed_page or int(pdf.get("start_page") or 1),
                "total_pages": known_total,
                "is_read": False,
            },
        )

        update_fields = ["last_opened_at"]
        if linked_mod and record.module_id != linked_mod.pk:
            record.module = linked_mod
            update_fields.append("module")
        if known_total > 0 and record.total_pages != known_total:
            record.total_pages = known_total
            update_fields.append("total_pages")
        if parsed_page is not None:
            record.last_page = parsed_page
            update_fields.append("last_page")
            if parsed_page > record.max_page_reached:
                record.max_page_reached = parsed_page
                update_fields.append("max_page_reached")

        # Never auto-mark as read on open; only honor explicit mark-read updates.
        if explicit_is_read is True and not record.is_read:
            record.is_read = True
            record.read_completed_at = timezone.now()
            update_fields.extend(["is_read", "read_completed_at"])
        elif explicit_is_read is False and record.is_read:
            record.is_read = False
            record.read_completed_at = None
            update_fields.extend(["is_read", "read_completed_at"])

        record.save(update_fields=list(dict.fromkeys(update_fields)))
        if explicit_is_read is True:
            from .achievements import evaluate_badges
            evaluate_badges(request.user)
        return Response(
            {
                "package_id": entry["package_id"],
                "reading_progress": _serialize_reading_progress(record, pdf),
            }
        )


@method_decorator(xframe_options_exempt, name="dispatch")
class OpenLibraryPdfView(APIView):
    """GET /api/v1/library/pdf/open/?token=...&download=0|1

    Streams the actual verified DepEd PDF bytes with inline or attachment
    disposition and frame-embedding support for the Lesson Overview reader.
    """

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request):
        token = request.query_params.get("token", "")
        try:
            payload = signing.loads(token, salt=PDF_TOKEN_SALT, max_age=PDF_TOKEN_MAX_AGE)
        except signing.BadSignature:
            raise PermissionDenied(
                "This PDF link has expired. Reopen the module from your Module Library."
            )

        user = get_object_or_404(SinagUser, pk=payload.get("user"), is_active=True)
        enrollment = _resolve_student_enrollment(user)
        if not enrollment:
            raise PermissionDenied("You are not enrolled in an active class.")

        package_id = payload.get("package_id")
        document_id = payload.get("document_id")
        entry = get_library_inventory_entry(package_id)
        if entry is None:
            raise PermissionDenied("This learning material is no longer available.")
        if entry["sinag_grade"] != enrollment.enrolled_class.grade_level:
            raise PermissionDenied("This learning material belongs to a different grade level.")
        if not entry["pdf"]["available"] or entry["pdf"]["document_id"] != document_id:
            raise PermissionDenied("No verified PDF is attached to this lesson.")

        ok, reason, path = verify_document_file(document_id)
        if not ok or path is None:
            raise ValidationError(f"Verified PDF unavailable: {reason}")

        as_download = request.query_params.get("download") in ("1", "true", "yes")
        filename = entry["pdf"]["filename"] or path.name
        file_size = path.stat().st_size

        # Support HTTP Range requests for smooth page streaming in embedded PDF viewers.
        range_header = request.META.get("HTTP_RANGE", "").strip()
        range_match = re.match(r"^bytes=(\d+)-(\d*)$", range_header)
        if range_match and not as_download:
            start = int(range_match.group(1))
            end = int(range_match.group(2)) if range_match.group(2) else file_size - 1
            if start >= file_size or end < start:
                return HttpResponse(status=416)
            end = min(end, file_size - 1)
            length = end - start + 1
            with path.open("rb") as fh:
                fh.seek(start)
                chunk = fh.read(length)
            response = HttpResponse(chunk, status=206, content_type="application/pdf")
            response["Content-Range"] = f"bytes {start}-{end}/{file_size}"
            response["Content-Length"] = str(length)
        else:
            response = FileResponse(
                path.open("rb"),
                as_attachment=as_download,
                filename=filename,
                content_type="application/pdf",
            )
            response["Content-Length"] = str(file_size)
            disposition = "attachment" if as_download else "inline"
            response["Content-Disposition"] = f'{disposition}; filename="{filename}"'

        response["Accept-Ranges"] = "bytes"
        response["Cache-Control"] = "private, max-age=300"
        return response
