# SINAG mobile performance improvement plan

Prepared 30 October 2026. Scope: student and teacher Android apps, shared mobile screens and supporting Django endpoints. This is an implementation plan, not a claim that optimizations have already shipped.

Execution update: backend optimization and the core shared-read/loading changes have now been implemented locally. See [implementation, measured query reductions and remaining device gates](SINAG_Performance_Implementation_2026-10-30.md). Proposed phone response-time targets below remain unverified until device profiling.

## Decision

Keep the current Expo/React Native and Django architecture. Improve how screens reuse server data, how much data they request and how efficiently the backend gathers it. Retain SINAG's visual design and learning behavior. Start with measured navigation bottlenecks; assess native runtime optimizations after the larger avoidable costs have been removed.

This follows established practices rather than attempting to reproduce another company's entire architecture:

- Meta describes measuring user journeys such as startup, scrolling and navigation in Facebook, Instagram and Messenger. For SINAG, measure its own learning and classroom journeys. Meta's native Baseline Profiles are evidence of its measurement-led approach; adopting them is not the first remedy for SINAG's repeated HTTP/SQL work. [Meta engineering](https://engineering.fb.com/2025/10/01/android/accelerating-our-android-apps-with-baseline-profiles/)
- Android recommends showing locally available information without waiting for a network call to finish or fail, while coordinating local and remote sources in the data layer. Apply this to eligible display data and existing explicitly downloaded learning content. Server authorization and confirmed learning results remain authoritative. [Android offline-first guidance](https://developer.android.com/topic/architecture/data-layer/offline-first)
- React Native recommends judging performance in release builds. Expo Go remains useful for development and functional checks; an installed release Android build supplies the final performance evidence. [React Native performance](https://reactnative.dev/docs/performance)
- TanStack Query supports React Native, including app-focus and connectivity integration. Recommend it for shared server-read state, request deduplication, invalidation and background refresh. This is a proposed SINAG dependency, not a claim that the named Meta apps use it. [TanStack React Native guide](https://tanstack.com/query/latest/docs/framework/react/react-native)

## Current evidence

See `SINAG_Performance_Review_2026-10-30.md` for the diagnosis and limitations.

| Finding | Impact |
|---|---|
| Student Home, Library and Skill Tree independently reload the same curriculum | Repeat network work during tab switching |
| Focus handlers clear content or set blocking loading state | Already visited screens visibly wait again |
| Student curriculum: 46 SQL queries at 10 modules; 126 at 30 | Repeated relationship and availability lookups |
| Teacher classes: 21 SQL queries at 10 classes; 61 at 30 | Per-class teacher and enrollment lookups |
| Library waits for two requests; teacher workspace waits for four | Slowest section delays other useful information |
| Homework lists serialize nested quiz content | Extra database, transfer and serialization work |

Query measurements used synthetic in-memory SQLite and forced authentication. They demonstrate repeated work, not actual handset latency. PostgreSQL connection timing and release-build handset measurements remain outstanding.

## Success measures

These are proposed engineering targets, to be confirmed against the baseline on the same Android phone and network. They are not guaranteed response times.

| Measure | Initial acceptance target |
|---|---|
| Returning to an already loaded tab | Useful cached content visible within 300 ms at p95; no blocking full-screen spinner |
| Reusing a fresh curriculum query across Home, Library and Skill Tree | One request for the same account/class/key within the freshness window; no duplicates while a request is in flight |
| Basic student curriculum fixture, 30 modules, no prerequisites | At least 75% fewer SQL queries than 126; query count does not grow per module in the basic case |
| Teacher class list fixture, 30 classes | At most 5 SQL queries, excluding authentication and allowing pagination overhead |
| Normal first-load core screen on agreed stable Wi-Fi | Initial goal: useful content within 2 seconds at p95, excluding AI generation and login; reassess after baseline |
| Slow/failed supplementary request | Other ready sections remain usable; a retry is offered for the failed section |
| Security and learning correctness | All relevant access, grading, account-switch, offline and completion regressions pass |

Collect at least 30 runs per key journey/build/network condition before interpreting p95; report sample count. Separate app startup, cold screen entry, warm tab return, refresh, submit-to-confirmation and AI generation. Never compare local SQLite milliseconds directly with a cloud-backed phone run.

## Stage P1 — Establish the baseline and regression gates

Priority: highest. Dependency: none.

- Record the working-tree scope and user changes before edits. Preserve current curriculum/refactor work.
- Add opt-in, low-overhead timing around the identified endpoints and navigation journeys. Record duration, SQL count, payload bytes, status and request count. Use route templates, not raw query strings, answers, tokens or student records in logs.
- Keep the existing in-memory benchmark reproducible and add meaningful query-growth regression tests for curriculum and class lists.
- Measure student Home → Library → Skill Tree → module → back, plus teacher dashboard → class → curriculum/roster → back.
- Capture device model, Android version, build mode, dataset size and network. Distinguish local server delay, database time, transfer and device rendering where instrumentation permits.

Deliverable: before-change baseline and repeatable test steps. Local synthetic work can proceed immediately; handset and cloud timings require the actual running setup.

## Stage P2 — Remove repeated backend work

Priority: highest. Dependency: P1 query baseline.

Primary areas: `api/views_curriculum.py`, `api/views_classroom.py`, `api/availability.py`, `api/serializers.py`, `api/access.py` where applicable.

- Fetch class/teacher relationships and enrollment evidence once for the request.
- Build a request-scoped availability context with the class prerequisite graph, mastery evidence, published item/completion sets, module graph and applicable access overrides.
- Reuse that context across the curriculum list. Keep the same central policy for list, detail, start and submission; do not create a weaker list-only authorization rule.
- Select related teacher data and annotate enrollment counts for class lists.
- Resolve assignment data once per quest serializer instead of repeating its lookup for separate fields.
- Test open and locked terms, prerequisite chains/cycles, overrides, school mismatch and changed/revoked content alongside basic query budgets.
- Use PostgreSQL query plans to justify any new indexes. Measure connection setup and deployment mode before changing connection reuse/pooling. Check Supabase connection limits before tuning.

Deliverable: equivalent authorized responses with substantially fewer queries. Prove both semantic parity and reduced query growth before frontend caching makes regressions harder to see.

## Stage P3 — Share read data and refresh without blocking navigation

Priority: high. Dependency: P1; integrate after P2 baseline comparison.

Primary areas: both app roots, API wrappers and screen data hooks; shared teacher UI receives app-specific adapters.

- Introduce one TanStack Query client per authenticated app session, with explicit keys including account, role/school scope, class, resource and filters where relevant. Preserve existing session-epoch/stale-response protections.
- Centralize curriculum, profile, achievements, classes and teacher workspace reads in reusable query hooks. Do not import the student API into the standalone teacher app through shared UI.
- Coalesce requests for identical keys. Reuse loaded data across tabs and show it while a background refresh occurs.
- Use memory caching first. Keep the existing downloaded-content store and durable submission outbox as separate responsibilities; do not replace their semantics with generic mutation retries or persisted query state.
- Use an initial 30-second freshness window for curriculum/homework summaries and 60 seconds for class lists and relatively stable catalog data. These are starting values, tuned by evidence. Completion, publication, membership and class changes explicitly invalidate affected keys immediately.
- Wire app foreground/connectivity events to the shared query lifecycle without triggering one fetch per mounted screen. Add the teacher connectivity dependency only if the chosen integration requires it.
- On logout/account switch: cancel reads, dispose the old client, reject late responses and create a new session scope. Retain/discard unsynced work only under the existing explicit owner-scoped policy.
- On definitive denied/revoked access, remove affected display cache and show the access state. Keep deliberate downloaded/offline behavior under its existing rules.
- Disable automatic write retries in the generic query layer. The existing event protocol governs retryable learning submissions; teacher publish/create/delete actions need explicit safe behavior.

Deliverable: returning to loaded screens feels immediate; refreshes remain accurate and account-isolated.

## Stage P4 — Load only what each screen needs

Priority: high. Dependency: P2/P3.

- Split first load from refresh: initial placeholders when there is no content, an unobtrusive refresh state when content exists, and section-specific errors.
- Let Library curriculum and homework resolve independently.
- Let teacher class header/curriculum/roster/skills load independently. Load a tab's heavy data when it is needed; retain it when returning.
- Add lightweight homework summary responses, omitting full problems/steps/hints from listing routes. Keep existing consumers compatible during migration.
- Fetch one authorized module summary/detail rather than downloading the whole class curriculum solely to locate that module. Include the same availability/lock information.
- Keep quiz start/detail validation authoritative; presentation prefetch must not unlock or grade content.
- Bound request timeouts and safe GET retry/backoff. Avoid retry storms when reconnecting. Timeout messages distinguish pending submission from confirmed rejection.
- Prefetch only a likely next read after the current screen is usable, with a small concurrency cap. Skip bulk/background downloads on poor connectivity; explicit downloads remain user-controlled.

Deliverable: smaller requests, independently usable sections and fewer blocking waits. No visual redesign required.

## Stage P5 — Profile Android rendering and AI workflows separately

Priority: medium, after network/database changes.

- Install a release Android build on the same phone, with separate Expo Go measurements for comparison. A development client alone is not final production-performance evidence.
- Measure frame stalls, component render cost, memory and image decode/loading. Replace large eager ScrollView maps with virtualized lists only where datasets/profile justify it; preserve scroll position and accessibility.
- Optimize image dimensions/caching and heavy component rerenders based on measurements. Keep the student shop artwork, ranks, profile, login, frames, banners and SINAG theme.
- Review startup work and the fixed minimum splash delay after measuring real initialization needs.
- Treat AI generation as its own journey: expose honest progress/cancel/retry states, measure retrieval/embedding/model/validation separately and ensure navigation remains responsive. Never substitute fabricated content or claim an unconfirmed generated result succeeded.
- Consider native Baseline Profiles or deeper platform work only if release profiling identifies native startup/navigation costs significant enough to justify the maintenance.

Deliverable: measured Android improvements and clear AI waiting behavior, preserving the product design.

## Stage P6 — Validate and roll out incrementally

Priority: required completion gate. Dependency: each implemented stage.

- Run backend learning-flow/authorization regressions, both app type checks and relevant client checks, plus new query-budget/cache-lifecycle tests.
- Add cases for concurrent consumers, canceled/late responses, stale data, explicit invalidation, student A → student B, teacher → another account, expired tokens, denied access, background/foreground and offline/reconnect.
- Exercise complete teacher publish/assign → student open/answer/complete → teacher results flow. Verify that warm caches update after each mutation.
- Compare baseline and final measurements under identical conditions; publish median/p95, request/query counts and payload changes, including unresolved outliers.
- Introduce one bounded change per reviewable commit. For a behavior-changing cache, provide a bypass switch useful for diagnosis; do not maintain two durable submission systems.
- Any shared database migrations remain a separately reviewed rollout step. Never run production migrations or write synthetic benchmark records to Supabase as part of local performance testing.
- Start with a small controlled tester group and inspect failures before wider release. Rollback preserves accepted server events, queued-work ownership and confirmed results; avoid schema changes that make rollback unnecessarily destructive.

Deliverable: an evidence-based before/after report, tested Android build and updated setup/test notes.

## Expected experience

Example: A student opens Home, then Library, then Skill Tree. After the first authorized curriculum load, all three consume the same session-scoped data. Returning to Library preserves its content and position. If stale, a single background refresh updates it. Completing a quiz invalidates affected progress/results; only the server-confirmed result changes credit. A teacher returning to a class sees the already loaded workspace while relevant sections refresh.

## Scope and implementation boundary

Proceed in order P1 → P2 → P3 → P4 → P5 → P6, with validation after each change. P1 and P2 are the first coding batch. Keep this P-series separate from SINAG's previously completed numbered feature phases.

No backend framework rewrite, paid infrastructure upgrade or database migration is assumed necessary at the start. Evaluate those only if measurements justify them. This document retains the approved plan; the linked implementation report records what has actually been completed and tested.
