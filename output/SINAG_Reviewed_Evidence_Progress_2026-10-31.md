# Reviewed assessment evidence — implementation checkpoint

## Delivered

- Migration `0036_reviewed_assessment_metadata` adds step assessment metadata, per-interaction evidence audit JSON, and a per-class evidence policy selector. Defaults preserve the existing `independent-first-v2` behavior.
- Saved attempts include nonempty assessment metadata. Empty metadata is omitted so existing content hashes are unchanged. Editing populated metadata changes the content version, protecting in-progress grading context.
- New attempts save the class evidence policy. An existing run keeps its original policy even if the class setting changes.
- The prospective `reviewed-first-v3` policy requires an independent-assessment purpose, no scaffold/support, family and subskill tags, and a current class-teacher review stamp bound to question text, diagram/alt text, answer key, format/options and evidence tags.
- Edited content/tags invalidate the review fingerprint. Review dates must be timezone-aware and not in the future.
- Prior unanswered exposures with the same recorded family also exclude mastery evidence. Within one run, a second eligible answer in the same family cannot update mastery again. Existing hint, practice and previously answered step exclusions remain.
- Each interaction records the candidate decision and whether it was enforced. Ordinary classes remain observation-only for these new rules; correctly graded work may still earn the normal first-completion reward even when it is not independent mastery evidence. Grading, completion, XP and mastery remain distinct concepts.

## Local unpublished content

`adaptive_pilot_drafts/neutral_assessments.json` and `adaptive_pilot_drafts/Teacher_Review_Packet.md` contain **18 original questions**, three diagnostic candidates plus three follow-up candidates for each of Fractions, Angles, and Algebra.

All 18 answer keys and grading checks passed locally. Candidate-selection questions are explicitly multiple choice. Answer keys and solution notes are teacher-only material, not part of the student prompt. These are original drafts, not claimed official DepEd assessment items.

All entries remain `review_status: pending` and `publication_status: draft`. No import, publication, shared-database update, placement grant, or class policy activation was performed.

## Scope and remaining limits

This completes the metadata/prospective-filter foundation and draft preparation, **not the whole Milestone 1 acceptance gate**. Review stamps are not yet exposed through a new teacher authoring/import workflow. Do not manually edit database fields to treat these drafts as approved.

The new filter establishes whether an answer can contribute evidence. It does **not** implement or enable a subskill-coverage progression gate. The normal mastery threshold remains 95%. Family/subskill sufficiency and legacy-transition rules still need the reviewed curriculum blueprint.

The short forms are not validated parallel tests. Teachers must review whether differences in addition/subtraction, multiplication/division, equation formats and contextual prerequisites make the forms adequately comparable. Geometry is text-described application, not yet a test of identifying relations from neutral diagrams. Algebra's rectangle item assumes perimeter knowledge; its bracketed equation assumes basic bracket interpretation. Narrow competency names or revise items accordingly.

Family identity is based on recorded tags, not automatic semantic duplicate detection. Historical untagged questions cannot be reliably matched to a family retrospectively. Teachers must review old exposures before certifying reserved follow-up novelty. The opt-in path examines earlier attempt snapshots; production history-size performance remains to be profiled before widespread activation. The existing curriculum-list query budget is unaffected.

Existing placement still uses its earlier teacher-attested distinct-problem rule. Do not use the pending draft bank to grant placement or describe that rule as validated family/subskill coverage. A subsequent change must bind placement and progression to the same approved evidence blueprint.

## Review checklist

For each draft, the mathematics teacher should confirm:

1. Correct answer and acceptable equivalent forms.
2. Prompt/alt text has no answer or substantive procedural help.
3. Competency/subskill match, prerequisite knowledge and age suitability.
4. Family tag reflects a genuinely equivalent question pattern, not merely a new UUID.
5. Diagnostic and follow-up coverage/comparability, and adequate reserve items after exposure.
6. Appropriate source/provenance description and accessible presentation.

Record approval or requested revisions in the packet. After that, implement the reviewed import/authoring workflow and versioned coverage policy; run it in observation mode before consequential access changes.

## Migration and rollback

Apply before starting the updated backend against an existing database:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe manage.py migrate
```

This adds migration 0036. It was exercised in disposable SQLite only and **has not been applied to Supabase by this work**. It does not approve content or enable the new policy for any class. Existing class defaults and mastery are preserved.

For application rollback, retain the additive database fields and their evidence records. Do not reverse the migration after recording reviewed evidence without preserving it. No existing probability history is recomputed automatically.

## Verification

Full regression suite: **350 tests passed, 7 skipped**, in 155.647 seconds. The final malformed-review-time guard and recommendation/performance regressions also passed **32 targeted tests** (the malformed-time case was added after the full suite began). All 18 draft answers passed local mathematical/grade checks. An existing equal-priority recommendation tie found during the first full run was corrected so practice consistently precedes ordinary module continuation.

Reproduce:

```powershell
cd D:\Sinag\sinag_backend
.\venv\Scripts\python.exe scripts\test_learning_flow.py
```

No mobile UI or native dependency changed in this checkpoint; a device walkthrough remains part of rollout, not evidence supplied by backend unit tests.
