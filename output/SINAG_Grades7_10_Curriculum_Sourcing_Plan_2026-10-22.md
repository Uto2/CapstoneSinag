# SINAG Grades 7-10 curriculum sourcing and production plan

Prepared 22 October 2026. Planning and public-source research only. No shared database changes, curriculum ingestion, AI generation or publication were performed. No new field evaluation or teacher approval is claimed.

## Proposed scope

Build a verified mathematics coverage map for Grades 7, 8, 9 and 10, then produce reviewed content in bounded batches. Interpret "all classes" as all four grade levels and their class sections. A class section should receive a teacher-controlled assignment of reviewed material; it should not need an independently generated full curriculum.

Use SY 2026-2027 as the provisional scheduling baseline, subject to confirmation by the participating school. Separate curriculum edition, source quarter, school year and actual school term. Retain older references as dated material until their applicability is established.

## Online findings and access limits

| Source | Useful material identified | Verification/access status on 22 October | Intended use |
| --- | --- | --- | --- |
| [DepEd Phase 1 curriculum page](https://www.deped.gov.ph/matatagcurriculumk147/) | Phase 1 mathematics guide for Grades 1, 4 and 7 | Indexed official page; direct fetch returned 403 in this research session | Grade 7 reference candidate; not a complete Grades 7-10 source |
| [DepEd learning-resource portal](https://sites.google.com/deped.gov.ph/deped-lrportal/revised-k-10-lms) | Lists a final 2023 Mathematics Grades 1-10 guide | Listing readable; embedded mathematics PDF was not independently retrieved or authenticated here | Locate the full guide and verify edition/page provenance |
| [DepEd Region VIII revised curriculum resources](https://sites.google.com/deped.gov.ph/r6910trainingprogramregion8/resources) | Revised Grades 6, 9 and 10 training references and a final K-10 guide collection | Official regional hub readable; linked SharePoint collection could not be resolved by the research tool | Obtain current grade-specific guides through the school's authorized access |
| [DepEd Ligtas Aral](https://www.deped.gov.ph/ligtas-aral/) | Indexed mathematics budgets of work, activity sheets/teacher notes and summative-assessment listings for Grades 7-10 | Identified in the official search index; direct page fetch returned 403. Individual packets not batch-downloaded or verified | Discover instruction and assessment resources; check each file's actual edition and contents |
| [DepEd San Juan learning-system updates](https://cid.depedsanjuancity.ph/learning-system-updates) | Three-term budgets-of-work section and links to 2026 calendar, lesson-planning and assessment policies | Public hub readable; individual grade mathematics attachments still need acquisition/verification | Current pacing/term mapping candidate for school confirmation |
| [DepEd Laoag learning-resource portal](https://sites.google.com/deped.gov.ph/sdo-laoag-lr-portal/home) | Three-term BOW section, ARAL mathematics materials, exemplars, activity sheets and learning packets | Public categories readable; embedded resource files not fully retrieved | Supplementary instruction and foundational remediation candidates |
| [DepEd three-term calendar announcement](https://www.deped.gov.ph/2026/04/01/advisory_three-term-calendar/) and [DO 009 dissemination](https://ozamiz.deped.gov.ph/wp-content/uploads/2026/04/DM-208-S.-2026.pdf) | SY 2026-2027 calendar transition and the published order | Official announcement indexed; division-hosted order text available in the search index. School applicability still needs confirmation | Explain why old quarter positions must be mapped explicitly to the current school schedule |
| [Grade 8 lesson exemplar example](https://portal.depedncrlrms.com/ebooks/lesson-exemplar-for-mathematics-8-quarter-4-lesson-3/download/4d5441314e546b3d) | A 14-page exemplar for interpreting primary-data graphs | PDF text retrieved. It includes restricted-use language and differing school-year references | Review instructional structure and provenance; do not treat public availability as redistribution permission |
| [Older DepEd LRMDS mathematics guide](https://lrmds.deped.gov.ph/detail/25/5455) | Grades 1-10 guide published in 2017 | Resource record readable; publication date established | Historical comparison only until a teacher establishes applicability; not evidence of current revised-curriculum alignment |

Some Ligtas Aral entries explicitly include MELCs in their labels, while other entries are linked to revised-curriculum material. This makes per-file edition checks necessary. A resource appearing on an official hub does not establish that it matches the school's current pacing or every other resource on that hub.

The local `MATATAG_Math_Grades_7_10_Complete.pdf` remains an unverified reference. A title or matching topic does not establish official authorship, completeness, current grade placement or current term placement. Compare it against the actual retrieved guides at competency level before using it as an authoritative RAG source.

## Recommended content structure

Design one reviewed, versioned content package per competency or coherent competency group. Keep class/student records separate from the reusable teaching material.

Proposed organization:

`curriculum edition -> grade -> domain/competency -> module package -> lesson/practice/assessment assets`

School-year pacing maps package versions to a school's terms and class assignments. Preserve source-quarter references in metadata rather than silently converting quarter numbers into term numbers. A module can span several teaching sessions; one weekly worksheet need not become a separate skill.

Each package should contain:

1. Measurable objectives, source references and prerequisites.
2. A short prior-knowledge check where useful, with independent/practice purpose identified.
3. A mobile-readable explanation, vocabulary, worked examples and appropriate original diagrams.
4. Guided practice with staged hints and useful answer explanations.
5. Independent assessment questions with explicit answer-format rules, checked keys and review text.
6. Remediation/practice variants and separate, previously unseen follow-up assessment questions.
7. Accessible text alternatives, offline media limits, content version and review/publication status.

Use diagnostic, assessment and follow-up labels consistently with SINAG's actual assessment/practice modes. Independent evidence follows the accepted first-independent-unseen-step policy; the 95% mastery threshold remains unchanged. An item bank alone does not establish calibrated BKT parameters or learning effectiveness.

## How this fits the current app

The existing app has grade/domain skills, class-owned modules, typed lesson items, quest steps, AI source metadata, teacher review and explicit assignment. Its RAG retrieval currently filters sources by grade and optional domain.

The proposed complete reusable library is a planned extension, not a claim that platform-wide versioned templates already exist. Current `LessonTemplate` records include creator/approval/remediation context; they should not be repurposed as unrestricted global sharing without an explicit ownership design.

Before coding, decide how source edition, exact pages/competencies, school year, package revision and school-term mapping will be represented. The existing source-chunk model does not by itself provide all that provenance or revision control. A single multi-grade PDF must not be indexed repeatedly under four grades without correct segmentation. Keep teacher guides/answer keys out of student-readable lesson payloads and ordinary student retrieval contexts.

Class reuse must preserve teacher ownership, school boundaries, review/release controls and per-student attempt identity. Updating a master package must not silently rewrite an assigned or already-started assessment.

## Work stages and deliverables

| Stage | Work | Reviewable deliverable | Exit condition |
| --- | --- | --- | --- |
| A. Verify sources | Obtain authoritative/current guide and BOW candidates for every grade; identify school-year applicability and exact pages; record access/reuse status | Source register with URL, issuing office, edition, year, grade, source section/page, retrieval date, hash when downloaded and applicability status | Each grade has verified governing references or a clearly identified acquisition gap |
| B. Map full scope | Extract the competency list; map current terms with teacher confirmation; audit existing app content, explanations and grade/domain source coverage | Grades 7-10 coverage matrix and a prioritized gap list | Every required competency has a disposition; no invented DepEd codes or guessed term mapping |
| C. Prove one package | Choose a Grade 7 competency supported by the verified map; prepare one complete module with checked grading and accessible presentation | One unpublished reference package and validation results | Mathematics and instructional review pass; app workflow works on an isolated test class |
| D. Prepare safe tooling | Define package schema, version/provenance storage and teacher-authorized class reuse; add validation and dry-run import | Concrete coding plan, then validated importer/template changes | Import is repeatable, atomic and does not overwrite published attempts; ownership/release tests pass |
| E. Produce content batches | Complete Grade 7's first approved term batch, then remaining Grade 7 coverage; proceed through Grades 8, 9 and 10 using the same specification | Reviewed lesson/activity/assessment packages and updated coverage counts | Each batch passes the package checklist and teacher approval; gaps remain visible |
| F. Assign and evaluate | Import drafts, explicitly review/release to approved test classes, test learner/teacher/offline/report flows | Class-ready package set and acceptance record | No grading, access, reward, duplicate-import or answer-exposure defects; full coverage claims match the matrix |

All four grades are mapped in Stage B; content production and publication are incremental. Supporting multiple sections means assigning approved package versions to those sections, with separate progress/release settings. There is no basis yet for a fixed total module count or production timeline: competency granularity, current BOW files and available teacher review determine those numbers.

## Package acceptance checklist

- Exact applicable source and competency mapping, including current scheduling context.
- Correct mathematics and unambiguous prompts, units, rounding and accepted input formats.
- Worked solutions, useful feedback and original or authorized visuals.
- Assessment coverage by objective and difficulty; sufficient evidence for the intended classroom use, with teacher judgment.
- Practice, hints, retries, exposed answers and independent assessment remain distinct.
- Separate unseen follow-up items; changing an identifier alone does not make a previously exposed question independent evidence.
- No student answer-key exposure; draft visibility, school ownership and explicit assignment remain enforced.
- On-phone readability, text scaling, keyboard, diagrams, offline handling and report/reward behavior verified.
- Reviewer, date, source provenance, version and publication decisions recorded.

## AI's role

Use AI to draft explanations, produce candidate examples and question variants, and help inspect alignment to approved source excerpts. Keep mathematical checking, grading-format tests and teacher review before publication. Do not use unattended generation to claim complete grade coverage, or a provider response as evidence that an answer key is correct.

Public resource discovery does not authorize copying every packet into Git, Supabase or an app download. Review the actual terms on each material. When reuse is restricted or unclear, link to the authorized reference and author original SINAG explanations/questions for review.

## Immediate next work

Prepare the verified source register and Grades 7-10 competency/term coverage matrix. Confirm the participating school's curriculum edition/year and pacing. Retain Fractions as a pilot candidate until the mapping establishes whether it is the selected Grade 7 objective or prerequisite remediation. Do not publish a full curriculum or ingest the unverified local PDF during this planning step.
