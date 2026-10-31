# SINAG Milestone 1: evidence and assessment audit

**Date:** 31 October 2026, Asia/Taipei. **Decision:** technical audit completed; do not enforce the proposed diversity gate or approve automatic placement from this bank yet.

## Scope and method

Audited the existing Grade 7 Charity class and all published linked assessment content: six modules, four skills, 21 distinct problems and 27 steps. The three primary pilot skills are Fractions, Angles & Parallel Lines, and Isolating Variables; Data Collection was inspected too because it is in the same class.

Database queries ran inside an explicit PostgreSQL READ ONLY transaction. No curriculum, accounts, mastery, enrollment, release rules or rewards were changed. Student identities and submitted answers were not exported. The local working snapshot is `dist/milestone-one-audit.json`; the shareable inventory contains only curriculum identifiers and audit classifications.

Checks covered: expected-display grading, accepted multiple-choice options, mathematical review of the written answers, scaffold/answer leakage, problem-family diversity, prerequisite configuration, independent-evidence provenance, and hypothetical gate impact. This is not a held-out predictive evaluation, official DepEd source verification, psychometric validation, or physical-device/diagram rendering test. Source labels inside questions were not treated as proof of provenance.

## Verified inventory and grading

| Skill | Problems | Steps | Coverage observed | Main limitation |
|---|---:|---:|---|---|
| Fractions | 5 | 6 | Addition, subtraction, multiplication, division, one contextual application | Procedures supplied; one response explicitly disclosed; no independent reserve form |
| Angles & Parallel Lines | 6 | 9 | Transversal vocabulary, angle relationships, missing angles, algebraic angle application | Several guided steps; algebra introduces a second skill; diagram alternative text gives away a relationship |
| Isolating Variables | 5 | 6 | Positive-integer two-step equations and two word applications | Three problems share the same basic equation-solving family; word equations already supplied |
| Data Collection and Frequency Distribution Tables | 5 | 6 | Vocabulary, collection methods, frequency counting, range | Does not demonstrate construction of a complete frequency table; one problem switches datasets between steps |

All **27 displayed answers were accepted** by the current grading function. Each of the **17 multiple-choice steps accepted exactly one listed option**. There are ten text-input steps. Written arithmetic results checked out, including the fractions, equation solutions, medicine-duration arithmetic and frequency count. These checks do not prove that every valid equivalent text answer is accepted or that every incorrect text answer is rejected. The SVG figure's rendered angle placement was not visually verified.

## Priority findings

### P0 — Embedded assistance can count as independent mastery evidence

Live eligibility in `bkt_engine/views.py:77-80` checks practice mode, recorded hints and prior interactions. It does not distinguish an independent item from a scaffolded instruction or an answer already disclosed in the prompt.

Concrete examples:

- Fractions step `09516c25-e59d-4d2d-97c8-ace0409f2f82` gives `15/2` and `7.5` as examples while asking for the daily quantity whose answer is exactly 15/2. The next step supplies that intermediate result again. Neither should count as independent evidence of constructing the original solution.
- Isolating Variables steps `6ef43a61-b40e-4aa6-aab3-cbd9836fa9ca` and `3e9a33e3-e8b5-4e7a-9a7a-af884870013b` provide the equations for the word problems. They may assess solving a supplied equation, but not independent translation from a story into algebra.
- Geometry problem `e4fec225-235a-487b-8657-0260d05394c9` asks students to identify corresponding angles while its alternative text says they are corresponding angles. Rewrite the alt text to describe positions objectively, retaining accessibility without revealing the answer. Later steps explicitly give the congruence relationship.

**Required:** explicit assessment-purpose/support metadata, reviewed neutral prompts for independent assessments, and practice classification for worked/scaffolded variants. Do not try to solve this solely with automatic keyword detection. Preserve old snapshots; use fresh reviewed variants instead of rewriting completed attempts.

### P1 — Distinct problem IDs do not establish diversity

The evidence helper counts distinct problem IDs; placement requires three distinct problems plus correct independent answers and >=95%. This is a useful structural guard, not a diversity guarantee.

For example, 4x−8=12, 12x−14=10 and the worked 6x−4=20 are three IDs but largely one two-step linear-equation family. Renumbering or cloning them does not demonstrate new subskill coverage. Multiple scaffolded steps within a problem also remain correlated evidence.

**Required:** teacher-reviewed family/subskill tags and purpose tags. Until implemented and reviewed, keep `evidence_status` observation-only and do not interpret a three-ID pass as a validated whole-topic placement decision.

### P1 — Current records cannot support enforcement without a transition

For Charity's three enrolled students, the audit found:

| Measure | Count |
|---|---:|
| Interactions across all classes | 43 |
| Interactions linked to Charity attempts | 9 |
| Explicitly eligible independent interactions across all classes | 0 |
| Interactions with unknown/legacy eligibility | 34 |
| Grade-matching mastery records | 3 |
| Records currently at or above 95% | 1 |
| Charity finalized assessment attempts | 3 |

With hypothetical minimums of three, four or five distinct traceable problems, **zero of the currently mastered records meets the evidence requirement**. This is an evidence-provenance gap, not proof that the student lacks knowledge. Relocking now would change the status of one mastered record without new contrary learning evidence.

**Required:** preserve existing access during observation mode, mark records as legacy/unverified, and offer fresh reviewed assessments. Do not backfill independent eligibility from correctness alone. Evaluate the new rule prospectively before enforcement.

### P1 — The bank has insufficient demonstrated reserve coverage

Five or six total problems per skill does not establish separate diagnostic, practice and reassessment banks. Many current questions are scaffolded or have only one representative of an operation. Once exposed, their reuse should not be sold as fresh independent evidence.

**Required:** map existing content into practice versus independent candidates, reserve new comparable items for follow-up, and provide an honest content-exhaustion state. Mathematical accuracy is necessary but does not certify independent assessment suitability.

### P2 — Progression is not configured

All three terms are currently unlocked. Charity has zero class skill-prerequisite edges and all six module prerequisite fields are null. There is no existing prerequisite route to exempt through placement.

**Required:** teacher-defined dependencies for actual successor skills, not arbitrary links between unrelated topics. A term order is not itself a knowledge dependency. Do not force Fractions → Geometry → Statistics into a chain solely to demonstrate branching.

### P2 — Coverage and context need refinement

- Fractions: current coverage supports basic positive-fraction operations. It does not establish broad mastery of signed rational numbers, every representation, or unfamiliar multi-step applications.
- Algebra: integer answers and similar equation forms dominate. Coverage of negative/fractional coefficients, variables on both sides, and checking solutions is not established by this bank.
- Geometry: the algebraic angle task blends geometric reasoning and equation solving under one skill label. Narrow its claim or separately identify the subskills assessed.
- Data problem `071e8403-7a5d-4561-afd7-dcfecffb978d` starts with 35 learners and then switches to a 20-learner dataset. Both numeric answers are correct, but the context transition should be made explicit or split into separate problems.

## Proposed policy for teacher review — not enabled

1. Preserve the 95% BKT threshold and independent-first-answer rule.
2. Count only reviewed independent-assessment items: no embedded answer, substantive procedural scaffold, recorded hint, practice run, or prior exposure to that question/family.
3. Use distinct problem families and required subskill coverage alongside probability. Do not deploy one universal three-problem rule as proof of every broad topic.
4. Proposed Fractions coverage: addition/subtraction, multiplication/division, and a contextual transfer item. The current bank needs neutral variants and reserved follow-up items before this can be approved.
5. Proposed Geometry coverage: identify a relationship from a neutral diagram, apply an equality/supplement rule, and solve a new missing-angle application. Keep algebra-heavy transfer separate unless its prerequisites and scoring are explicitly defined.
6. Proposed Algebra coverage: independent equation solving, word-to-equation construction, and solution checking/transfer. Multiple coefficient variations alone count as one family for diversity.
7. Require a fresh follow-up after support. If none exists, recommend teacher review rather than recycling exposed questions as evidence.
8. Treat mastery probabilities as estimates, not official grades or validated learning gains. Keep defaults documented; there is no eligible pilot dataset here to justify fitting parameters.

The specific counts and coverage should be approved against a narrower competency definition and evaluated in the pilot. The audit supplies a draft coverage map, not a substitute for the mathematics teacher's curricular judgment.

## Work order to close Milestone 1

1. Review and approve the problem classifications in the accompanying inventory. Prioritize direct answer leakage and alt-text leakage.
2. Add family/subskill and independent/practice/support-level metadata; snapshot it in attempts and record the evidence exclusion reason.
3. Produce neutral independent variants and reserved follow-up forms for the selected competencies. Keep existing guided items as practice; do not silently change historical assessment records.
4. Configure a versioned pilot evidence policy based on that reviewed bank. Run it in observation mode and report coverage/exhaustion/legacy impact.
5. Verify denial of guided/repeated-family evidence, no duplicate replay updates, all existing query budgets, and unchanged legacy access during transition.
6. Obtain teacher approval of coverage and prerequisite dependencies before enabling consequential progression or using placement on these skills.

**Milestone status:** the read-only audit is finished. Milestone 1 as a whole remains open until content classification, the reviewed coverage policy, and the controlled transition are implemented and verified. No enforcement or placement grants were changed in this audit.
