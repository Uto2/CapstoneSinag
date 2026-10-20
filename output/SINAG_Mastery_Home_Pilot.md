# Mastery-connected student home pilot

The student home in `sinag_student/src/app/(tabs)/skill-tree.tsx` now consumes
`learning_overview` from `GET /api/v1/classes/my-lesson-modules/`. Existing
module fields and the curriculum preview remain available.

The overview supplies the recommended module, action label, current per-skill
BKT estimates, mastered skill count, and an explanation when no next lesson is
available. The home displays teacher assignments separately and warns when
local submissions still await server confirmation. Returning from a lesson,
pulling to refresh, or receiving an offline sync event refreshes curriculum data.

Completion and mastery remain separate. Multiple modules for one skill count
as one tracked skill. Missing mastery is `not_assessed`, with a null probability.
The existing 95% policy and independent-first evidence rules are unchanged.
Completed modules below the threshold prompt teacher follow-up; replaying a
previous assessment is not recommended as new mastery evidence.

## Grade 7 pilot content

Create drafts for a selected Grade 7 class from the backend directory:

```powershell
.\venv\Scripts\python.exe manage.py seed_grade7_mastery_pilot --class-id CLASS_UUID
```

The command creates two modules: **Angle pair relationships** (Term 1 Week 2)
and **Interior and exterior angles of polygons** (Term 1 Week 3). Each contains
a short note and ten distinct numeric assessment questions. The latter skill
requires mastery of the former. Stable IDs make reruns leave existing pilot
content and teacher edits intact. Other content and term release settings are
preserved. Content is marked AI generated and remains in draft for teacher
review. No official competency codes are invented.

In the teacher app, review and approve the items, publish the modules, and
release Term 1 as appropriate. Students can then study the first module, submit
independent answers, and access the second once the prerequisite reaches 95%.
The existing backend availability policy enforces access, including teacher
overrides. Teacher overrides do not grant mastery.

The full Grades 7–10 topic list remains a curriculum preview; this command does
not turn every objective into a published lesson or import the entire list.
The pilot uses one tracked skill per module; grouped topic requirements and
an evidence-count minimum are not introduced here. Five questions was an
earlier proposal, not a change to the approved evidence policy.

Unlocks continue to follow current server mastery and release conditions.
Permanent earned unlocks after later mastery decreases are not implemented.
Predictive calibration and device/browser visual acceptance remain separate
validation work.

## Verification

```powershell
# Isolated in-memory database; does not connect to the shared database.
.\venv\Scripts\python.exe scripts/test_learning_flow.py api.tests_learning_overview api.tests_phase3

# Run in sinag_student:
node node_modules/typescript/bin/tsc --noEmit
```

The backend run passes 49 tests, including draft creation/idempotency,
submission → BKT mastery → prerequisite unlock → next recommendation,
completion without mastery, the exact 95% boundary, locked direct module
access, missing evidence, and duplicate skill counting. TypeScript passes.
