# SINAG pilot preparation

Prepared 2026-10-07; updated 2026-10-08. This is a proposed trial and checklist; no students have been recruited and no assessments have been published.

A pilot is a limited classroom trial before broader deployment. Start with one teacher and a small group selected with that teacher, then expand to one class once usability and connectivity defects are resolved. Use the Android phones actually available at school. Confirm other supported platforms before treating them as release targets.

## Proposed curriculum

Start with Grade 7 foundational Fractions. It currently has four steps with supplied review text and published modules somewhere in the configured database. Those aggregate counts do not establish that a particular pilot class has a complete module or that the math is reviewed. Check that class individually. This is a foundational numeracy trial, not a claim that a complete MATATAG term is implemented. Teachers must confirm the competency codes and term mapping.

The initial suggestion of 2–3 complete skills cannot yet be supported by the database inventory. Isolating Variables has no steps or published modules; Angles & Parallel Lines lacks a published lesson; other entries include test skills. Complete and review those before expanding scope. Do not bulk-fill the 22 missing review texts with unreviewed AI answers.

Use [draft assessment forms](SINAG_Phase8_Pilot_Assessments_DRAFT.json) as editable preparation. A teacher must review their mathematical correctness, difficulty, answer formats and curriculum fit. These are not validated equivalent tests. Create separate pre/post/transfer quests with new steps; never reuse answered steps as new mastery evidence. Approval and explicit assignment remain required.

## Device walkthrough

Record device/model/OS/client/build/API endpoint and anonymous test-user labels for each result. Do not record passwords, tokens or real learner names.

| Case | Expected result | Status |
|---|---|---|
| Teacher creates class; student joins | Correct school/class and roster | Pending on device |
| Teacher opens Terms → Manage lessons and activities | Authoring works with the teacher app session | Pending on device |
| Homework → Create AI homework → AI Review Queue | Draft retained; approval adds private-library content | Pending on device |
| Approve/reject/edit and return to class | Approved/rejected history retained; no implicit assignment | Pending on device |
| Assign/cancel/fail/retry/unassign | Native confirmation works; one correct assignment | Pending on device |
| Correct/wrong answers; leave and reopen | Saved run and original timer; no new deadline | Pending on device |
| Finalize; compare student and teacher reports | Actual denominators/rewards; no duplicate credit | Pending on device |
| View answer review and Home completion | Correct step order and completion label | Pending on device |
| Targeted practice → independent follow-up | Only target receives it; practice contributes no mastery evidence | Pending on device |
| Download, airplane mode, cold restart | Owner's pending work survives; no fabricated grade/reward | Pending on device |
| Interrupt sync, reconnect, replay again | Same event reconciles once; failures remain visible | Pending on device |
| Logout/account switch while work is pending | No replay or cached private content attributed to another user | Pending on device |
| Large text, keyboard, safe areas, TalkBack | Tasks remain usable; controls/diagrams have useful labels | Pending on device |
| Teacher exports CSV | Native share sheet and exported values verified | Pending on device |

Follow the LAN and client instructions in [the rollout checklist](SINAG_Phase8_Manual_Checklist.md). Android JavaScript/Hermes export success verifies bundling; it is not an installed APK or a device walkthrough. No phone/emulator was connected during this work.

## Evaluation record

Record anonymous learner ID, skill/competency, form, question/step, attempt, independent/assisted status, confirmed correct/denominator, pending/rejected status, timestamp, device/network conditions and absence/incomplete reason. Keep missing evidence separate from zero.

Compare pre/post/transfer independent performance with denominators and missing-data rates. Record the conditions and limitations; a small uncontrolled trial supports descriptive observations rather than causal claims. Ask teachers/students to attempt the main tasks and record time, errors and assistance.

For BKT calibration, use the stored `Interaction.mastery_before` and saved `mastery_parameters` (`p_s`, `p_g`) from eligible confirmed evidence. The predicted correct-answer probability before the response is `p_l_before * (1 - p_s) + (1 - p_l_before) * p_g`. Never substitute `mastery_after` or the learner's current BKT state. Exclude legacy observations without saved parameters. Freeze model settings and define held-out learners/responses before evaluating Brier/log loss and calibration bins. Current records do not constitute a suitable evaluated pilot dataset.

## Before starting with learners

1. Teacher confirms Fractions scope and signs off content/assessment forms for the chosen class.
2. Complete the device cases above and repair critical failures.
3. Complete a controlled updated-app walkthrough against approved Supabase test records. Read-only database checks and a local recovery copy do not replace it.
4. Confirm HTTPS/proxy/static serving, operational logging and actual production endpoints in staging. Confirm secret rotation privately where required.
5. The current source ZIP has been extracted and hash verified (see `phase8-source-archive.json`); it includes uncommitted application work and `sinag_shared`. Preserve deployable builds and private configuration separately, identify a previous compatible build, rehearse rollback and assign an operator. A source archive alone is not a proven deployment rollback.
6. Back up uploaded files separately and verify their recovery; the tested public-schema dump does not cover Supabase Auth/Storage/platform settings or actual objects.
7. Agree school permissions, anonymous evaluation records, retention/archiving/deletion handling and incident ownership before real learner data is collected.

The official [DepEd MATATAG curriculum page](https://www.deped.gov.ph/matatagcurriculumk147/) is a curriculum reference. The teacher must establish which competencies and remediation scope this limited trial covers.
