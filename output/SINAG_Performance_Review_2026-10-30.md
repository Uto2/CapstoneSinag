# SINAG performance review — 30 October 2026

The reported symptom is noticeable loading during navigation in both student and teacher apps, tested through Expo Go on an Android phone. This review inspects the current working files, including the user's recent backend refactor. Application behavior has not been changed.

## Confirmed findings

1. **Returning to screens triggers new requests and blocking loading states.** Student Home clears curriculum, streak and achievement state on every focus, then sends three requests. Library and Skill Tree independently request the same curriculum endpoint on focus. The teacher dashboard also switches to its loading state and refetches classes on focus. This makes ordinary return navigation visibly wait for the network again.
2. **Database work grows per module/class.** The student curriculum endpoint initially prefetches items, but its per-module availability checks repeat class, teacher, enrollment and prerequisite-graph queries. The teacher class list separately fetches teacher records and enrollment counts for each class. These checks should remain enforced; their inputs can be fetched once per request.
3. **Some screens wait for unrelated data.** Library waits for both curriculum and homework requests before updating either section. Teacher class workspace waits for four requests before updating classroom, roster, skills and curriculum. An individual slow request therefore delays the entire view.
4. **List requests can return more content than their screen needs.** Homework serialization includes nested problems, steps and hints. Student module detail refetches the whole curriculum summary to locate one module. Lightweight summaries and authorized detail endpoints would reduce processing and transfer size.
5. **The existing offline cache does not avoid normal online requests.** Student cached GET data is read after a network failure, rather than serving as a shared fresh-data cache for normal navigation. Successful cacheable responses also await a storage write before resolving. Teacher API requests lack a general timeout, which affects recovery when connections stall rather than normal healthy response speed.

## Isolated measurement

Synthetic data was created only in an in-memory SQLite database. Real current endpoint code and DRF serialization ran with forced authentication. Each module contained one published reading item, in an open term, with no prerequisites. Every response returned HTTP 200.

| Endpoint | Records | SQL queries | Local endpoint time |
|---|---:|---:|---:|
| Student curriculum | 1 module | 10 | 12.8 ms |
| Student curriculum | 10 modules | 46 | 34.5 ms |
| Student curriculum | 30 modules | 126 | 99.9 ms |
| Teacher class list | 1 class | 3 | 7.2 ms |
| Teacher class list | 10 classes | 21 | 19.9 ms |
| Teacher class list | 30 classes | 61 | 44.6 ms |

These are single-run diagnostic measurements, not Android or live PostgreSQL response times. They exclude phone rendering, token validation, network and database connection latency. They demonstrate query growth; they do not establish the number of seconds experienced by the user. More complex prerequisite configurations may do additional work.

A separate connection attempt to the configured PostgreSQL database failed with `OperationalError` before query timings could be collected. No application records were read or written by that attempt, and no connection details were included in this report. This failure does not establish that the database is unavailable to the user's running app. Effective connection reuse is currently configured as zero seconds; changing that requires checking the actual server mode and database connection limits.

## Other contributors requiring device measurement

- Expo Go runs development code. React Native documents additional development-mode JavaScript overhead and recommends assessing performance in a release build. The improvement on this particular phone has not been measured.
- Phone-to-PC Wi-Fi, PC load and backend-to-database latency can add time. No handset/network trace was available in this review.
- Large lists or images may affect rendering, but there is no device profile proving that graphics are the main bottleneck. The shared entrance animation lasts 220 ms; the 1.2-second minimum splash affects startup, not each tab return.
- AI generation separately waits for external embedding/model services and should be measured independently from ordinary navigation.

## Recommended implementation order

1. Record endpoint timing/query counts and Android cold/warm navigation timings. Optimize curriculum and class-list queries using bulk-loaded relationships, enrollment counts and a request-scoped availability context. Preserve all school, enrollment, publication and release rules.
2. Add a shared, per-user read cache and duplicate-request coalescing. Retain loaded content during background refresh; reserve full-screen loading for first entry. Invalidate affected entries after mutations, completion and class changes. Clear/isolate data on logout/account switch. Server authorization and confirmed grading remain authoritative.
3. Render independently loaded sections as they become ready; load roster/content only when needed. Use summary payloads for lists and authorized detail endpoints when opening content. Add bounded request timeouts without retrying writes unsafely.
4. Profile a release Android build on the same phone. Optimize rendering/assets only where measured. Check database connection reuse/pooling against the deployed server and Supabase limits if connection timing proves significant.

Validate before/after with the same data and navigation sequence. Track request count, query count, response bytes, median/p95 request duration and time until useful content appears. Rerun authorization, account isolation, offline and learning-flow regressions for any implementation.

## Evidence locations

- `sinag_student/src/app/(tabs)/index.tsx`: focus reload and state clearing.
- `sinag_student/src/app/(tabs)/library.tsx`: focus reload and joint request barrier.
- `sinag_student/src/app/(tabs)/skill-tree.tsx`: repeated curriculum fetch.
- `sinag_student/src/app/curriculum/module/[moduleId].tsx`: class-wide summary fetch for detail.
- `sinag_teacher/src/app/dashboard.tsx`: focus reload.
- `sinag_shared/TeacherClassWorkspace.tsx`: four-request loading barrier.
- `sinag_backend/api/views_curriculum.py`: `MyLessonModulesView`.
- `sinag_backend/api/availability.py`: repeated per-module policy inputs.
- `sinag_backend/api/views_classroom.py` and `api/serializers.py`: class and homework serialization.
- `sinag_student/src/lib/api.ts` and `sinag_teacher/src/lib/api.ts`: cache and request handling.

Reproducible diagnostic scripts and raw results are local ignored files under `sinag_backend/dist/performance-audit-20261030/`. They do not change application source. `profile_local.py` is explicitly restricted to in-memory SQLite; `ping_configured_db.py` only attempts `SELECT 1` and does not print connection details.

References: [React Native performance](https://reactnative.dev/docs/performance), [Django database optimization](https://docs.djangoproject.com/en/6.0/topics/db/optimization/).
