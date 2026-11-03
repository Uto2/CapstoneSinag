# Phase 7 — AI Co-Pilot tiered pools and visual generation

Date: 2026-11-02. Branch: `sinagImprovementsTesting`, based on `c9ceb02` plus the existing working tree. No commit or push was performed.

**Status: local implementation and automated verification complete.** Shared/production databases were not accessed. Phase 8 pilot activation was not performed. There is no new Phase 7 migration.

## Delivered behavior

### Generation and validation

- `rag_engine/utils.py::generate_tiered_pool` requests structured JSON containing 1–5 problems per tier (Easy, Medium, Hard), one direct step and at most six scaffolds per problem. Fixed quiz generation remains a separate path.
- Active topic micro-skills (code, name, description) and mapped visual modes are provided alongside grade/domain-locked curriculum retrieval context. The mapping is recorded in `sinag_shared/adaptive/visual_topic_modes.json`, derived from master-plan Stage 4.2. This is an application mapping, not a new DepEd curriculum verification.
- `api/tiered_pools.py` validates bounded payloads, family uniqueness, distinct normalized problem text, scaffold shape, visual mode/kind compatibility, private answers, accessibility, givens limits and LaTeX restrictions through the existing visual validators.
- Unknown, inactive or wrong-topic micro-skill codes are stripped to null with a sanitized warning. Drafts remain editable; approval requires an active topic code on every step.
- Invalid generated widgets downgrade to a validated text or MCQ fallback. If the fallback cannot be validated, the draft retains an unanswered text step requiring teacher repair. No answer or correctness is invented.
- Class-exposed questions/families are filtered during generation and rechecked at approval. Filtering can leave an incomplete pool; approval then requires restoring the requested tier balance.
- Family IDs are bounded to the actual database limit of 64 characters. Structured private answers remain in JSON and are never squeezed into the 255-character answer-display column.

### Async jobs and publication

- Teacher-owned endpoints: `GET/POST /api/v1/teacher/tiered-pools/` and `GET /api/v1/teacher/tiered-pools/{job_id}/`.
- Requests validate current teacher/class ownership, grade, optional target module, topic micro-skills, visual selection and the existing AI throttle. A client UUID makes retrying an ambiguous request idempotent; reusing it with changed settings is rejected.
- The existing worker handles `AIDraftJob(kind='tiered_pool')` using row-lock leases, stale-lease protection, three-attempt retry limits and sanitized error types. Provider calls run outside the transaction. The existing struggle-remediation worker branch remains intact.
- Successful jobs create private templates and `LessonReviewQueue(status='in_review')`; they do not auto-publish.
- Approval checks the draft fingerprint, current access, tier balance, tags, visual answers and adaptive pool readiness. It preserves widget configs/private answer specs and writes reviewed assessment fingerprints: direct steps are independent evidence; scaffolds are practice.
- Repeated or concurrent approval produces one quest. A selected module receives the approved activity; otherwise the quest enters the teacher's homework library and requires assignment before student release. Existing module/release/access rules still apply.

### Teacher studio

- The class studio's AI quiz workflow offers **Fixed quiz** or **Generate tiered pool**, with count, mapped visual mode and optional teacher focus.
- The UI distinguishes queued/running, failed and review-ready states. Polling and late responses are scoped to the current owner/topic; retrying keeps the request identity.
- Review/edit preserves tier, family, micro-skill, direct/scaffold identity, widget config and private answers. Teachers can preview using the existing single detail-sheet engine/native renderer, edit configuration and private expected answers, or convert a widget to text/MCQ and supply a replacement answer.
- Fixed-quiz conversational refinement is disabled for tiered drafts to prevent losing adaptive metadata. Teachers can edit directly or generate another tiered pool from the studio.
- `sinag_teacher/scripts/test-ai-copilot.cjs` is included in the teacher `test:visual` command. The existing student performance harness now explicitly mocks the new studio child component.

## Final verification receipts

| Check | Result | Receipt |
|---|---|---|
| Full SQLite regression and migration-drift check | **480 tests, OK; 14 PostgreSQL-only skips; no model changes detected** | `Phase7_CoPilot_SQLite.txt` |
| Isolated PostgreSQL suite | **151 tests, OK, no skips**, including Phase 7, visual, adaptive, core-pool, struggle and completion/publication concurrency checks | `Phase7_CoPilot_Postgres.txt` |
| Both apps: TypeScript, ESLint and every `scripts/test-*.cjs` | **38 commands, all exit 0**. Three optional browser scripts explicitly skipped in this batch and were then executed separately below | `Phase7_CoPilot_Client.txt`, `Phase7_CoPilot_Client_Results.json` |
| Chromium visual checks | **Passed**: six math keypads; 13 Wave 6A board kinds; five specialized Wave 6B board modes and solid/net variants | `Phase7_CoPilot_Browser.txt` |
| Final TypeScript checks after the private-answer field label change | **Both passed** | `Phase7_CoPilot_Final_Student_Typecheck.txt`, `Phase7_CoPilot_Final_Teacher_Typecheck.txt` (empty on success) |
| Shared studio ESLint import-boundary check | **Passed** for the three modified studio components | `Phase7_CoPilot_Shared_Lint.txt` (empty on success) |
| Scoped `git diff --check` | **Passed** | Terminal receipt |

The new `api/tests_ai_schema.py` contains 21 tests, including two PostgreSQL-only tests. Coverage includes mock-provider structured output, whitelist repair, unsafe/missing fallbacks, wrong-topic modes, exposure filtering, tier/scaffold bounds, database field limits, private-answer preservation, authenticated/idempotent jobs, retry/stale leases, revoked class ownership, fingerprint tampering, review edits, reviewed publication and concurrent approval.

The client Co-Pilot test exercises production editor serialization and component hooks with controlled HTTP responses: metadata/private-spec round trips, visual-to-plain conversion, queued versus ready states, retry identity, polling and account-response isolation. These are component tests, not physical-device measurements.

All database tests used disposable SQLite or the local PostgreSQL cluster at `127.0.0.1:55440`; the PostgreSQL test database was destroyed and the cluster stopped after testing. The standard shared application database configuration was not used for test connections.

## Limits and remaining operational checks

1. **No live Gemini generation was performed.** Provider responses and retrieval context are mocked in generation tests. Verify provider acceptance, real retrieval relevance, mathematical correctness and latency on a deliberately configured local preview before pilot use.
2. Unique family IDs and normalized text checks cannot establish semantic diversity by themselves. Teachers must inspect mathematical correctness, genuine family separation and appropriate difficulty. A small 3–15 problem draft may exhaust fresh evidence before mastery; it is not a complete Core Pool release (which has separate 8/8/6 requirements).
3. The visual editor exposes advanced JSON fields. Validation and preview exist, but a guided per-mode form builder and adaptive conversational revision are not included.
4. Unknown/local topic names without a verified catalogue mapping offer plain text/MCQ. Do not guess visual mappings or activate topics merely to bypass this restriction.
5. No full authenticated teacher session on a physical Android phone was performed in Phase 7. TalkBack, touch editing, keyboard overlap, rotation/resume and the deferred 3 GB performance check remain separate device work.
6. No shared migration, production rollout, broad curriculum authoring or Phase 8 activation was performed. Existing unrelated working-tree changes were preserved.

See `sinag_shared/visual/PHASE7_COPILOT.md` for local usage and repeatable checks.
