# SINAG Master Technical & Architectural Improvement Plan

**Revision 3 (2026-11-01), final for review:** D1, D2, D4 approved. D3 is **hybrid delivery** (bundled Core Pool + downloadable teacher packs), see **Stage 2B**. D6: offline-started attempts **always count** toward topic mastery. D7: artwork **left untouched**. No code, tests or migrations have been written for this plan.
## Upgrade 1: Multi-Tier Adaptive BKT Quiz Engine with Micro-Skill Remediation
## Upgrade 2: Offline-First Visual Math, Graphing & Scratchpad Engine

> [!IMPORTANT]
> This is a **planning document only**. No implementation code is included. File paths are given for the files that already exist in the repository (verified on 2026-10-31) and for the files this plan proposes to create.

---

## 0. Read First: Checking the Request Against the Real Codebase

I checked the request against the current repository. These seven points change how the plan has to be built. Each one is handled in the stages below.

| # | What the request assumes | What the repository actually has | How this plan handles it |
|---|---|---|---|
| R1 | A bare React Native project with `android/app/src/main/assets/` | `sinag_student` and `sinag_teacher` are **Expo SDK 57 managed / CNG** apps with no committed `android/` folder. `expo prebuild --clean` regenerates and **wipes** that folder. | The source assets live in `sinag_student/assets/math_engine/`. A custom **Expo config plugin** (`plugins/withMathEngineAssets.js`) copies them into `android/app/src/main/assets/math_engine/` on every prebuild or EAS build. The runtime URL stays `file:///android_asset/math_engine/index.html`. |
| R2 | The mobile app writes directly to Supabase | Both apps call a **Django REST backend** (`sinag_backend`), and Django connects to the Supabase PostgreSQL database. Mobile apps never connect to Supabase directly. | "Log `struggle_events` to Supabase" becomes: an outbox entry, then `POST /api/v1/struggle-events/` (Django), then a PostgreSQL table. No Supabase client SDK is added, and no RLS surface is opened. |
| R3 | BKT grades interactive answers fully offline | The approved policy says **the server decides** grades, mastery and XP. Offline answers stay `pending` until the server confirms them (`offlineSync.ts`, `submissionResult.ts`). | Two layers. The client runs a **provisional** BKT/tier machine so the student gets instant feedback and offline item selection. The server **replays** every event with the same algorithm and its result is final. Both implementations are checked against one shared test-vector file. |
| R4 | Hints adjust P(G)/P(S), and every scaffolded step updates topic P(L) | The approved conservative policy (`independent-first-v2`, `reviewed-first-v3`) **leaves hinted, repeated and scaffolded steps out of topic mastery** (`assessment_policy.reviewed_exclusion` → `scaffolded_assessment`). | Default (recommended, **Decision D1**): hints and scaffold sub-steps update **micro-skill diagnostic BKT** in real time but **not** topic P(L). Hint-weighted topic BKT is an opt-in policy version. Section 2.4 explains a modelling flaw in naive hint scaling. |
| R5 | Fast-Track skips the remaining questions | `finalize_attempt` requires **every** `step_ids` entry to be answered. `content_snapshot` fixes the item set when the attempt starts. | A new `QuestLine.delivery_mode = 'adaptive'`. The snapshot holds the **whole pool**, and the attempt records a growing `served_step_ids`. Fixed-mode quests keep working exactly as they do today. |
| R6 | MathLive and KaTeX are fully separate | MathLive uses the KaTeX font family. | One **shared `fonts/` directory** (`.woff2` only) serves both libraries, so the ~300 KB of fonts is not shipped twice. |
| R7 | `npm install …` covers everything | `react-native-svg@15.15.4` and `@tanstack/react-query@5` are already installed. `react-native-gifted-charts` has a **gradient peer dependency**. JSXGraph, KaTeX and MathLive are only **sources to copy**; if RN code imports them, Metro would bundle them into the JS bundle. | Use `npx expo install` for native modules. Install the web libraries as **devDependencies**. Add an ESLint `no-restricted-imports` rule so they are never imported from RN code (Stage 3.2). |

### Decision log (revision 2, 2026-10-31)

| ID | Decision | Status |
|---|---|---|
| **D1** | Hints and scaffold sub-steps update **micro-skill** BKT only. Topic P(L) uses independent evidence only. | ✅ **Approved** |
| **D2** | Assessment packs carry hashed canonical answers only. Widget answer specs ship only in practice and remediation packs. Hashing is upgraded from plain salted SHA-256 to a per-item salted **PBKDF2** (Section 2B.6). | ✅ **Approved** (hashing detail refined) |
| **D3** | **Hybrid delivery**: a default SINAG Core Pool (Easy/Medium/Hard for every topic) is **bundled in the APK**, and downloadable teacher-approved quizzes and remediation packs are layered on top when online. | ✅ **Approved**. Fully designed in **Stage 2B** |
| **D4** | Fast-Track gate: P(L) ≥ 0.95 **and** ≥ 4 eligible observations **and** ≥ 1 independent correct at Hard **and** ≥ 2 distinct problem families. Without it, the current parameters reach 0.95 after 3 easy correct answers (0.30 → 0.69 → 0.92 → 0.98). | ✅ **Approved** |
| **D5** | Per-class rollout flag `Class.adaptive_engine_enabled`. | ✅ Assumed (recommended default) |
| **D6** | Do bundled-pool attempts that **start offline** (no server-issued attempt, no verifiable start time or deadline) count toward **topic** P(L)? | ✅ **Approved: Yes, always.** All other evidence rules still apply (independent-only, D4 gate, family exposure, 14-day sync window). Teachers see an **"Offline-started"** tag on these attempts. See 2B.5 for the accepted trade-off. |
| **D7** | Convert the referenced PNG artwork to WebP? | ✅ **Declined.** Shop, leaderboard and other artwork stay exactly as they are. The engine and content must fit their own size budgets. |

> [!WARNING]
> **Correction to the D3 answer:** SINAG does **not** bundle any question modules in the APK today. All curriculum (modules, quests, problems) comes from the server, and offline use relies on `src/lib/offlineLearning.ts` manual downloads (`MAX_DOWNLOADS = 3`, `MAX_BYTES = 1,000,000`, `STORE_BYTES = 1,500,000`, a 7-day lease). The only bundled files are images and icons. The bundled Core Pool is therefore **new infrastructure**, not an extension of something that already exists. That is why it gets its own stage (2B).

---

## 1. Target Architecture Overview

```mermaid
flowchart LR
    subgraph Student["Student App (Expo / RN)"]
        AR["Adaptive Runner<br/>app/quest/adaptive.tsx"]
        TM["Provisional Tier Machine<br/>lib/adaptive/*.ts"]
        ME["MathEngineView<br/>(1 WebView per screen)"]
        SP["SVG Scratchpad Overlay"]
        OB["Outbox<br/>lib/offlineSync.ts"]
        PK["Adaptive Pack Store<br/>lib/adaptive/adaptivePack.ts"]
    end
    subgraph Backend["Django Pedagogical Engine"]
        IV["SubmitInteractionView<br/>(authoritative replay)"]
        SM["bkt_engine/adaptive.py<br/>tier state machine"]
        SD["api/struggle.py<br/>struggle detector"]
        JQ["AI Draft Job Queue<br/>process_ai_jobs"]
        RAG["MATATAG RAG<br/>rag_engine/utils.py"]
        RQ["Teacher Review Queue"]
    end
    subgraph Teacher["Teacher Educator Studio"]
        AL["Struggle Alerts"]
        RS["Remediation Screen"]
        CP["AI Co-Pilot (tiered pools + widgets)"]
    end
    DB[("Supabase PostgreSQL")]
    PK --> AR --> TM
    AR <--> ME
    SP -.overlay.- ME
    AR --> OB --> IV --> SM --> SD
    SD --> DB
    SD --> JQ --> RAG --> RQ
    RQ --> RS
    SD --> AL
    CP --> RAG
    IV --> DB
```

**Core invariants**. These must hold in every stage:

1. **The server is authoritative**: grades, P(L), XP, tier history, unlocks and struggle events are confirmed only by Django.
2. **Fixed quests stay as they are**: existing `delivery_mode='fixed'` quests behave byte-for-byte as today. All adaptive behaviour is behind `delivery_mode='adaptive'` **and** the class flag.
3. **Replay idempotency**: every adaptive event keeps the existing `event_id` / `payload_hash` contract.
4. **Human in the loop**: AI never assigns anything to a student. Every draft goes into `LessonReviewQueue`.
5. **One WebView per screen**, never inside `FlatList`, `SectionList` or `ScrollView` item renderers.
6. **No Gemini call inside the answer-submission transaction**. Calling it there would bring back the ~8 s latency we just removed.
7. **Bundled is not released**: Core Pool content in the APK is only reachable through a teacher-published `LessonItem` and the normal availability rules (Stage 2B.4).
8. **Shipped content is immutable**: a released Core Pool item is never edited in place. Fixes ship as new rows, revocations or patch packs.

---

## Stage 1: Database Schema & Migration Plan

### 1.1 Entity-relationship target

```mermaid
erDiagram
    Skill ||--o{ MicroSkill : "has"
    QuestLine ||--o{ Problem : "pool"
    Problem ||--o{ ScaffoldedStep : "steps"
    MicroSkill ||--o{ ScaffoldedStep : "tags"
    SinagUser ||--o{ UserMastery : "topic BKT"
    SinagUser ||--o{ UserMicroSkillMastery : "diagnostic BKT"
    MicroSkill ||--o{ UserMicroSkillMastery : "tracked"
    QuestAttempt ||--o{ Interaction : "records"
    QuestAttempt ||--o{ StruggleEvent : "source"
    MicroSkill ||--o{ StruggleEvent : "failing"
    StruggleEvent ||--o| RemediationPlan : "drafts"
    StruggleEvent ||--o{ AIDraftJob : "enqueues"
    RemediationPlan ||--o{ LessonTemplate : "practice/followup"
```

### 1.2 Migration sequence

The latest migration is `0036_reviewed_assessment_metadata`. All new migrations are **additive** and **nullable or defaulted**, so live Supabase rows need no table rewrite.

| Migration | Purpose |
|---|---|
| `sinag_core/migrations/0037_microskills_and_difficulty_tiers.py` | `MicroSkill`, `Problem.difficulty_tier`, `ScaffoldedStep.micro_skill`, `ScaffoldedStep.presentation`, `ScaffoldedStep.answer_spec` |
| `0038_adaptive_delivery_and_mastery_state.py` | `QuestLine.delivery_mode`, `QuestLine.adaptive_config`, `QuestAttempt.adaptive_state`, `QuestAttempt.served_step_ids`, `UserMastery` tier/fast-track fields, `UserMicroSkillMastery`, `Class.adaptive_engine_enabled` |
| `0039_interaction_adaptive_evidence.py` | `Interaction.difficulty_tier`, `micro_skill`, `answer_payload` (JSONB), `scaffold_depth`, `client_provisional` (JSONB) |
| `0040_struggle_events_and_ai_jobs.py` | `StruggleEvent`, `AIDraftJob`, `RemediationPlan.micro_skill`, `RemediationPlan.origin` |
| `0041_visual_widget_config.py` | `Problem.visual_widget_config` (JSONB), `Problem.widget_schema_version` |
| `0042_backfill_microskills.py` (data migration, `RunPython` with a no-op reverse) | Promote existing `ScaffoldedStep.assessment_metadata['subskill_id']` strings into `MicroSkill` rows and set the FKs |
| `0043_core_pool_releases.py` | `ContentPackRelease`, `QuestLine.content_origin`, `Problem.revoked_at` / `revoked_reason`, `QuestAttempt.origin` / `client_started_at` / `core_pool_release` (Stage 2B) |

### 1.3 Table and field specification

#### `MicroSkill` (new)
| Field | Type | Rules |
|---|---|---|
| `id` | UUID PK | |
| `code` | `SlugField(max_length=96, unique=True)` | Pattern `^g(7|8|9|10)_t[1-3]_[a-z0-9]+(_[a-z0-9]+)+$`, e.g. `g7_t1_polygons_interior_angle_sum` |
| `skill` | FK → `Skill` (PROTECT) | Must match the grade and term encoded in `code` (`clean()` plus a DB `CheckConstraint` where possible) |
| `name` | `CharField(160)` | Student-facing label |
| `description` | `TextField(blank)` | For teachers |
| `deped_code` | `CharField(50, null)` | MATATAG competency code |
| `sort_order` | `PositiveSmallIntegerField` | Order within the topic |
| `is_active` | `BooleanField(default=True)` | Retire codes without deleting them, so old evidence keeps working |

Index: `(skill_id, sort_order)`.

> [!NOTE]
> `Skill.parent_skill` already exists. I chose **not** to store micro-skills as `Skill` rows: they would then show up in the skill tree, prerequisite graph, teacher mastery grids and `UserMastery`, which would break the "topic = node" contract that the Constellation map depends on.

#### `Problem` (modified)
| New field | Type | Default | Notes |
|---|---|---|---|
| `difficulty_tier` | `CharField(8, choices=easy/medium/hard)` | `'medium'` | Indexed with `(quest_id, difficulty_tier)` |
| `family_id` | `CharField(64, blank)` | `''` | Promoted from `assessment_metadata.family_id` so exposure checks are fast and indexed |
| `visual_widget_config` | `JSONField(default=dict)` | `{}` | Validated by `api/widget_schema.py` (Stage 4.3) |
| `widget_schema_version` | `PositiveSmallIntegerField` | `0` | `0` = no widget |

#### `ScaffoldedStep` (modified)
| New field | Type | Default | Notes |
|---|---|---|---|
| `micro_skill` | FK → `MicroSkill` (PROTECT, null) | `null` | **Required** for adaptive-pool steps (publication validator) |
| `presentation` | `CharField(10, choices=direct/scaffold)` | `'direct'` | A `direct` step is the single final-answer item. `scaffold` sub-steps appear only in scaffold mode |
| `answer_spec` | `JSONField(default=dict)` | `{}` | Structured grader spec for widget answers (e.g. `{"kind":"line","slope":2,"intercept":-1,"tol":0.05}`). `expected_regex` stays for text answers |

Constraint: each `Problem` in an adaptive pool must have **exactly one** `direct` step and **0 to 6** `scaffold` steps (publication-time validation).

#### `QuestLine` (modified)
| New field | Type | Default |
|---|---|---|
| `delivery_mode` | `CharField(10, choices=fixed/adaptive)` | `'fixed'` |
| `adaptive_config` | `JSONField(default=dict)` | `{}`. Keys: `start_tier`, `promote_streak`, `demote_window`, `min_items`, `max_items`, `time_limit_seconds`, `require_hard_for_fast_track` |

#### `QuestAttempt` (modified)
| New field | Type | Notes |
|---|---|---|
| `served_step_ids` | `JSONField(default=list)` | Ordered list of direct and scaffold steps actually shown. `step_ids` stays the **pool** (snapshot contract unchanged) |
| `adaptive_state` | `JSONField(default=dict)` | Server-replayed machine state: `tier`, `streak`, `recent`, `scaffold_mode`, `served_problem_ids`, `families_seen`, `terminal_reason`, `machine_version` |
| `terminal_reason` | `CharField(24, blank)` | `fast_track`, `max_items`, `pool_exhausted`, `time_expired`, `struggle_handoff` |

#### `UserMastery` (modified)
| New field | Type | Notes |
|---|---|---|
| `current_tier` | `CharField(8, default='easy')` | Entry tier for the next adaptive attempt |
| `model_version` | `CharField(40, blank)` | e.g. `bkt-tiered-v1` |
| `mastered_at` | `DateTimeField(null)` | First crossing of the threshold |
| `fast_tracked_at` | `DateTimeField(null)` | Set only when mastery was reached through Fast-Track |

#### `UserMicroSkillMastery` (new, diagnostic only)
| Field | Type |
|---|---|
| `id` | UUID PK |
| `user` | FK → `SinagUser` (CASCADE) |
| `micro_skill` | FK → `MicroSkill` (PROTECT) |
| `p_l` | `FloatField(default=0.3)` |
| `observations` | `PositiveIntegerField(default=0)` |
| `consecutive_errors` | `PositiveSmallIntegerField(default=0)` |
| `recent` | `JSONField(default=list)`: last 6 outcomes `{c, tier, hint, scaffold, at}` |
| `updated_at` | `DateTimeField(auto_now=True)` |

Unique: `(user, micro_skill)`.

#### `Interaction` (modified)
| New field | Type | Notes |
|---|---|---|
| `difficulty_tier` | `CharField(8, blank)` | Tier when served |
| `micro_skill` | FK → `MicroSkill` (SET_NULL, null) | Copied from the snapshot so later retagging does not rewrite history |
| `answer_payload` | `JSONField(default=dict)` | Structured widget answer. `normalized_answer` is limited to 128 chars and cannot hold graph state |
| `scaffold_depth` | `PositiveSmallIntegerField(default=0)` | 0 = direct step |
| `client_provisional` | `JSONField(default=dict)` | What the device showed the student (`p_l`, `tier`, `is_correct`). Stored for audit and parity monitoring only, **never trusted** |

#### `StruggleEvent` (new)
| Field | Type | Rules |
|---|---|---|
| `id` | UUID PK | |
| `event_id` | `UUIDField(unique, null)` | Idempotency for client-reported events |
| `student` | FK → `SinagUser` | |
| `class_ref` | FK → `Class` | |
| `skill` | FK → `Skill` | |
| `micro_skill` | FK → `MicroSkill` | |
| `attempt` | FK → `QuestAttempt` (SET_NULL, null) | |
| `trigger` | `CharField(24)` | `repeated_error`, `stagnation`, `scaffold_exhausted`, `struggle_handoff` |
| `evidence` | `JSONField` | `{interaction_event_ids:[…], p_l_window:[…], micro_p_l, tier_path:[…]}` |
| `source` | `CharField(16)` | `server_detected` / `client_reported` |
| `status` | `CharField(16, default='open')` | `open`, `seen`, `drafting`, `in_review`, `released`, `resolved`, `dismissed` |
| `remediation_plan` | OneToOne → `RemediationPlan` (SET_NULL, null) | |
| `occurred_at`, `created_at`, `resolved_at` | DateTime | |
| `resolved_by` | FK → `SinagUser` (null) | Teacher dismissal is auditable |

Constraints:
- **Partial unique index**: `UNIQUE(student_id, micro_skill_id) WHERE status IN ('open','seen','drafting','in_review','released')`, so each student has at most one active struggle per micro-skill.
- Index `(class_ref_id, status, created_at DESC)` for the teacher dashboard.

#### `AIDraftJob` (new)
| Field | Type |
|---|---|
| `id` | UUID PK |
| `kind` | `CharField(32)`: `struggle_remediation`, `tiered_pool` |
| `struggle_event` | FK (null) |
| `requested_by` | FK → `SinagUser` (null; system jobs) |
| `payload` | JSONField |
| `status` | `queued`, `running`, `succeeded`, `failed`, `cancelled` |
| `attempts` | `PositiveSmallIntegerField` (max 3) |
| `run_after` | DateTime (exponential backoff) |
| `last_error` | `CharField(200)`: error type only, never provider payloads |
| `locked_until` | DateTime (worker lease) |

#### `RemediationPlan` (modified)
| New field | Notes |
|---|---|
| `micro_skill` FK (null) | Targets a sub-skill instead of only the whole topic |
| `origin` | `assessment_review` (existing flow) / `struggle_event` (new) |

`source_attempt` stays required. Struggle plans point to the attempt where the struggle happened. `api/remediation.source_context` is relaxed to accept **finalized adaptive attempts** as well as finalized assessments.

#### `Class` (modified)
| New field | Default |
|---|---|
| `adaptive_engine_enabled` | `False` |
| `struggle_alerts_enabled` | `True` |

### 1.4 Migration safety checklist
1. Run `manage.py makemigrations --check` in CI (already done in `scripts/test_learning_flow.py`).
2. Run `manage.py sqlmigrate` for each migration and review it. Confirm that adding **no column** causes a table rewrite on PostgreSQL (nullable or constant defaults are metadata-only on PG ≥ 11).
3. Create the partial unique index with `AddIndex` + `condition=` (or `UniqueConstraint(condition=…)`). Use `CREATE INDEX CONCURRENTLY` through `SeparateDatabaseAndState` if `Interaction` exceeds about 1M rows.
4. Run `scripts/test_learning_flow_postgres.py` against a **Supabase branch or staging project** before production.
5. Apply to production with `manage.py migrate` (`BypassSandbox`), outside class hours. This avoids a repeat of the earlier `0036` incident where code was deployed before its migration.
6. **Deploy order**: migrate first, then backend, then mobile. Backend serializers must tolerate older apps that do not send the new fields.

---

## Stage 2: Adaptive BKT Tier Transition, Fast-Track & Scaffolding State Machine

### 2.1 Tier-scaled BKT parameters

These are **model priors** (`model_version = 'bkt-tiered-v1'`), not fitted values. They live in one canonical module, `sinag_backend/bkt_engine/tiers.py`. Clients receive them inside the adaptive pack and **never hardcode them**.

| Tier | P(G) guess | P(S) slip | P(T) learn | Rationale |
|---|---|---|---|---|
| Easy | 0.30 | 0.05 | 0.10 | Easy items are guessable and rarely slipped, so a correct answer is **weak** evidence. |
| Medium | 0.20 | 0.10 | 0.10 | Same as the current defaults. |
| Hard | 0.10 | 0.15 | 0.10 | A correct Hard answer is **strong** evidence. Errors are more often slips, so the penalty is softer. |

The existing rules still apply on top:
- `effective_guess_probability()` multiple-choice floor: `P(G) = max(P(G_tier), min(0.5, 1/k))`.
- `validate_bkt_parameters()`: `P(G) < 1 − P(S)`.

**Why this also protects against farming:** a client that only picks Easy items cannot reach the Fast-Track gate, because Easy evidence is weak **and** the gate requires a Hard correct answer (D4).

### 2.2 Update equations (unchanged math, tiered inputs)

```
Correct:   P(L|obs) = P(L)(1−S) / [P(L)(1−S) + (1−P(L))G]
Incorrect: P(L|obs) = P(L)S     / [P(L)S     + (1−P(L))(1−G)]
Transition: P(L_t) = P(L|obs) + (1 − P(L|obs)) · T
```

The implementation stays in `bkt_engine/utils.update_bkt_probability`. A new resolver, `bkt_engine/tiers.resolve_parameters(mastery, tier, step_type, options, policy)`, returns `(p_t, p_s, p_g_effective, audit_dict)`. That `audit_dict` is saved in `Interaction.mastery_parameters` together with `model_version` and `tier`.

### 2.3 Two BKT tracks updated after every step

| Track | Updated by | Feeds |
|---|---|---|
| **Topic P(L)** (`UserMastery`) | Only **eligible** direct steps: independent, unhinted, not previously exposed, reviewed (per policy) | Mastery, Fast-Track, unlocks, teacher grids |
| **Micro-skill P(L)** (`UserMicroSkillMastery`) | **Every** graded step: direct and scaffold, hinted or not, using the tier parameters (hinted steps use the Easy row) | Item selection, struggle detection, teacher alerts, remediation targeting |

This gives "real-time P(L) after every scaffolded step" (the micro-skill track) without inflating topic mastery (D1).

### 2.4 Hint policy and a modelling warning

> [!WARNING]
> **Naively raising P(G) for hinted answers is wrong for incorrect responses.** In `P(L|wrong) = L·S / (L·S + (1−L)(1−G))`, a larger G makes `(1−G)` smaller, so the posterior **rises**. A student who answers wrong *even with a hint* would be penalised **less** than one who answers wrong without help, which is the opposite of what a teacher would expect.

| Policy version | Hinted direct step → topic P(L) | Hinted step → micro-skill P(L) |
|---|---|---|
| `adaptive-independent-v3` (**recommended default**) | Excluded (`evidence_exclusion_reason='hinted'`) | Updated with Easy-tier parameters |
| `adaptive-hint-weighted-v3` (opt-in per class) | Correct: `G_eff = min(G_tier + 0.15·h, 0.6)`. Incorrect: base tier G (asymmetric, documented as a heuristic) | Same |

### 2.5 State machine

```mermaid
stateDiagram-v2
    [*] --> Placement
    Placement --> Easy: P(L) < 0.50 or no record
    Placement --> Medium: 0.50 ≤ P(L) < 0.80
    Placement --> Hard: P(L) ≥ 0.80
    Easy --> Medium: 3 consecutive independent correct
    Medium --> Hard: 2 consecutive independent correct
    Medium --> Easy_Scaffold: 2 errors in last 3 items
    Hard --> Medium_Scaffold: 2 errors in last 3 items
    Easy --> Easy_Scaffold: 2 errors in last 3 items
    Easy_Scaffold --> Easy: 1 independent correct direct item
    Medium_Scaffold --> Medium: 1 independent correct direct item
    Easy_Scaffold --> StruggleHandoff: scaffold exhausted twice
    Easy --> FastTrack: gate passed
    Medium --> FastTrack: gate passed
    Hard --> FastTrack: gate passed
    FastTrack --> Mastered
    Easy --> Completed: max_items / pool exhausted / time
    Medium --> Completed: max_items / pool exhausted / time
    Hard --> Completed: max_items / pool exhausted / time
    StruggleHandoff --> Completed
    Mastered --> [*]
    Completed --> [*]
```

#### Transition rules (defaults; teachers can override them in `adaptive_config`)

| Rule | Condition | Effect |
|---|---|---|
| **Placement** | Attempt start | Tier from `UserMastery.p_l` (table above), or the teacher's `start_tier`. `current_tier` from a previous attempt wins if it is lower (cautious resume). |
| **Promote** | `streak ≥ promote_streak[tier]` (Easy 3, Medium 2), counting only independent, unhinted, first-response correct **direct** steps | Tier +1, `streak = 0` |
| **Demote + scaffold** | ≥ 2 incorrect direct responses in the last 3 items at this tier | Tier −1 (floor Easy), `scaffold_mode = true`. The next item opens with its scaffold sub-steps |
| **Scaffold inside an item** | A direct step in normal mode is answered **incorrectly** | In assessment-adaptive the item is recorded and its scaffold sub-steps are shown **for learning** (micro-skill evidence only). In practice-adaptive the student retries after the scaffold |
| **Exit scaffold mode** | 1 independent correct direct item | `scaffold_mode = false` |
| **Fast-Track** | `P(L) ≥ 0.95` **and** ≥ 4 eligible observations **and** ≥ 1 eligible correct at Hard (or ≥ 2 at Medium if the pool has no Hard items, flagged in the report) **and** ≥ 2 distinct `family_id` **and** last response correct | Terminal `fast_track`: finalize, mark mastered, award the bonus, unlock |
| **Struggle handoff** | At Easy with scaffold mode, all scaffold sub-steps of 2 items failed | Terminal `struggle_handoff`, plus a `StruggleEvent(trigger='struggle_handoff')`. The student sees a supportive message, never a "fail" screen |
| **Completed** | `served_direct ≥ max_items` (12), pool exhausted, or deadline | Terminal |
| **Minimum length** | No terminal state except time/struggle before `min_items` (4) | Prevents a 1-item "mastery" |

#### Item selection (deterministic, so the server can verify it)
1. Candidate set = pool problems at the current tier, minus problems already served, minus `family_id`s already seen in this attempt **or in earlier attempts** (reuses `assessment_policy.previously_exposed_family`).
2. Rank candidates by **lowest micro-skill P(L)** among their direct-step micro-skills, so the weakest sub-skill gets targeted.
3. Break ties with a seeded PRNG: `seed = sha256(attempt_id + served_count)`, the same in Python and TypeScript.
4. If no candidate is left at the tier, use the nearest tier (prefer lower), then terminal `pool_exhausted`.

**Server verification:** `SubmitInteractionView` replays the machine. A served problem that is in the pool but differs from the server's own choice is **accepted**, with `adaptive_state.selection_mismatch += 1`. This is logged for parity monitoring and is not punished. A problem **outside the pool** is rejected with 403.

### 2.6 Fast-Track rewards and unlocks
- **Bonus XP:** `post_reward(user, f'mastery:{skill_id}', amount, 'mastery_bonus')`. The ledger `source_key` makes it **once per student per skill, forever**. Amount = `50 + 5 × skipped_direct_items`, capped at 100.
- **Unlock:** no new unlock code. `availability.prerequisite_status` already reads `UserMastery`. The response returns `unlocked_skill_ids` (diff of the prerequisite status before and after) so the Constellation map can animate the newly lit node.
- **Offline:** the client can show "Mastery reached, confirming…" but **never unlocks gated content offline**. That content may not be downloaded, and the server has not confirmed the result.

### 2.7 Struggle detection rules (`sinag_backend/api/struggle.py`)

| Trigger | Condition (per student × micro-skill) |
|---|---|
| `repeated_error` | ≥ 2 incorrect first responses on the same micro-skill within one attempt, **or** ≥ 3 of the last 5 micro-skill observations incorrect |
| `stagnation` | Topic P(L) < 0.60 **and** \|ΔP(L)\| < 0.02 across the last 4 eligible observations |
| `scaffold_exhausted` | Every scaffold sub-step of one problem is incorrect |
| `struggle_handoff` | Terminal state from 2.5 |

- **Debounce:** the partial unique index (1.3) plus a 24 h cool-down after `dismissed`.
- **Cost budget:** detection reads only `UserMicroSkillMastery.recent` (already locked in the same transaction). It adds **at most 2 queries** to `/bkt/interaction/`, enforced by a new assertion in `api/tests_performance.py`.
- **Client-reported events:** accepted only if every `evidence.interaction_event_ids` entry exists as a **confirmed** `Interaction` owned by that student. Otherwise the server returns 202 and stores nothing (the server will detect the struggle itself on sync).

### 2.8 Remediation pipeline

```mermaid
sequenceDiagram
    participant S as Student App
    participant API as Django /bkt/interaction/
    participant SD as struggle.py
    participant J as AIDraftJob worker
    participant RAG as MATATAG RAG
    participant T as Teacher Studio
    S->>API: answer event (online or replayed offline)
    API->>SD: evaluate micro-skill window (same txn)
    SD-->>API: StruggleEvent(open) created
    API-->>S: graded response (+ adaptive state)
    Note over API,J: on attempt finalize (or 30 min idle)
    API->>J: enqueue struggle_remediation job
    J->>RAG: grounded prompt (micro-skill, evidence, avoid exposed problems)
    RAG-->>J: Step 1 refresher + scaffolded practice, Step 2 follow-up
    J->>T: LessonTemplates → LessonReviewQueue (status in_review)
    T->>T: Teacher sees alert with exact failing micro-skill
    T->>API: approve / edit / reject → release_plan()
    API-->>S: Practice + Follow-up assignments appear in AI Tutor & BKT Remediation
    S->>API: Follow-up independent correct + micro P(L) ≥ 0.70
    API->>SD: StruggleEvent → resolved
```

- **Step 1:** a concept refresher note (grounded Markdown) plus an **untimed practice-adaptive** quest restricted to the failing micro-skill, Easy→Medium, scaffolds always available.
- **Step 2:** a **Medium** follow-up with exactly 1 new problem. It must not reuse any exposed question (the existing `validate_followup_payload` check) and is assessment mode.
- **Worker:** `sinag_core/management/commands/process_ai_jobs.py` uses `SELECT … FOR UPDATE SKIP LOCKED` leases, 3 retries with backoff, and stores error types only. It runs on a host cron or scheduler every minute. The teacher's "Draft now" button can also run a job synchronously for that teacher only.
- **Class-wide signal:** if ≥ 30% of a class (minimum 3 students) have open events on the same micro-skill, the teacher dashboard suggests a **whole-class reteach** instead of N individual plans.

---

## Stage 2B: Hybrid Content Delivery (Bundled Core Pool + Downloadable Teacher Packs)

### 2B.1 Two content layers

```mermaid
flowchart TB
    subgraph APK["Layer 1: Bundled SINAG Core Pool (in the APK)"]
        CP["core_pool/g7_t1.sinagpack … g10_t3.sinagpack<br/>(12 grade-term files, lazy-loaded)"]
        CM["core_pool/manifest.json<br/>release version + SHA-256 per file"]
    end
    subgraph NET["Layer 2: Online layer (Django → Supabase)"]
        TP["Teacher-approved quizzes<br/>(existing downloads, adaptive packs)"]
        RP["Remediation packs<br/>(Step 1 practice + Step 2 follow-up)"]
        RV["Core Pool status<br/>revocations + patch packs"]
    end
    R["Adaptive Runner<br/>source resolver"]
    CP --> R
    TP --> R
    RP --> R
    RV -.revoked ids / patches.-> R
```

**Source resolver priority**, applied when the student opens an adaptive activity:
1. A **released remediation pack** for this student and micro-skill (highest priority, most targeted).
2. A **teacher-approved adaptive quiz** attached to the module, if it is downloaded or the device is online.
3. The **bundled Core Pool** for the topic, minus revoked items and plus any downloaded patch items.

The class must still allow the topic (module published, term unlocked, prerequisites met) for every layer, Core Pool included. Bundling the content does **not** make it a back door around teacher release rules (2B.4).

### 2B.2 Server-side identity: bundled content must be real database rows

Every bundled problem and step must exist on the server with the **same UUIDs**. Otherwise the server cannot grade, replay or store `Interaction` foreign keys.

| Rule | Detail |
|---|---|
| Ownership | The Core Pool is system-owned: `QuestLine.content_origin = 'core_pool'`, `created_by = NULL`, `is_shared = True`. It is authored or reviewed by app admins (`admin_engine`) and never by a single teacher. |
| Immutability | Once a release ships, its problems and steps are **frozen**. Edits create **new rows** in the next release. Old rows stay so that old APKs keep grading correctly. Enforced in `save()` and the admin API: steps referenced by any `ContentPackRelease` with status `active` or `deprecated` refuse updates to graded fields. |
| Release record | A `ContentPackRelease` row is created when `manage.py build_core_pool --release N` exports the pack. |
| Revocation | If a shipped item turns out to be wrong, `Problem.revoked_at` is set. The server excludes its evidence (`evidence_exclusion_reason = 'revoked_content'`) and clients skip it after their next status sync. |

#### `ContentPackRelease` (new, migration `0043`)
| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `version` | `PositiveIntegerField(unique)` | Monotonic: 1, 2, 3, … |
| `channel` | `CharField(16)` | `core_pool` (later possibly `regional`) |
| `manifest_sha256` | `CharField(64)` | Hash of `manifest.json` |
| `file_hashes` | JSONField | `{ "g7_t1": "sha256…", … }` |
| `problem_ids` | JSONField | Frozen membership list |
| `status` | `CharField(12)` | `building`, `active`, `deprecated`, `revoked` |
| `min_app_version` | `CharField(20)` | |
| `kdf_params` | JSONField | `{ "alg": "pbkdf2-sha256", "iterations": 20000 }` (2B.6) |
| `built_by`, `built_at` | FK, DateTime | Audit |

#### Additional field changes (migration `0043`)
| Model | Field | Default |
|---|---|---|
| `QuestLine` | `content_origin` (`teacher` / `core_pool` / `remediation`) | `'teacher'` |
| `Problem` | `revoked_at` (DateTime, null), `revoked_reason` (Char 200) | null / `''` |
| `QuestAttempt` | `origin` (`online_started` / `offline_started`) | `'online_started'` |
| `QuestAttempt` | `client_started_at` (DateTime, null) | Claimed start time for offline-started attempts. Kept only for information, never trusted for deadlines |
| `QuestAttempt` | `core_pool_release` (FK → `ContentPackRelease`, null) | Which release the device used |

### 2B.3 Build and packaging pipeline

```
sinag_backend/sinag_core/management/commands/build_core_pool.py
    → validates: every topic has ≥ 8 Easy, ≥ 8 Medium, ≥ 6 Hard problems, micro-skill tags,
      widget schemas, LaTeX sanitizer, unique family_id per topic, no revoked items
    → writes  sinag_student/assets/core_pool/{g7_t1..g10_t3}.sinagpack  (minified JSON)
    → writes  sinag_student/assets/core_pool/manifest.json  (version, per-file SHA-256, kdf params)
    → creates ContentPackRelease(status='building'), switched to 'active' when the APK ships
```

| Concern | Design |
|---|---|
| **Keep pools out of the JS bundle** | Do **not** `require()` the pools as `.json`. Metro would compile them into the Hermes bundle, adding startup parse time and permanent heap memory on 3 GB phones. Use a custom extension **`.sinagpack`**, registered in `metro.config.js` → `resolver.assetExts`, so Metro treats it as a binary asset. |
| **Loading** | `src/lib/content/corePool.ts` resolves `Asset.fromModule(require('../../assets/core_pool/g8_t2.sinagpack'))`, then calls `downloadAsync()` (a local copy on first use) and reads the file with `expo-file-system`. Only **one grade-term file** is parsed at a time, and only when an adaptive activity in that term opens. A bounded LRU cache holds at most 2 parsed files in memory. |
| **Dependencies** | `expo-asset` and `expo-file-system` already exist transitively in `node_modules`. Declare them explicitly with `npx expo install expo-asset expo-file-system` so versions are pinned to SDK 57. |
| **Integrity** | On first load of each file, verify its SHA-256 against `manifest.json`. A mismatch (corrupted or tampered install) disables that file and shows "Connect to refresh content." |
| **Do not copy into AsyncStorage** | Android AsyncStorage is SQLite-backed with a small default quota, and the existing offline download store is capped at 1.5 MB. Pools are read from the asset file on demand. Only **progress state** (served items, provisional tier, outbox) goes into AsyncStorage. |
| **Size estimate** | About 1.5 KB per problem (text, 1 direct step, 2–4 scaffold steps, widget config, hashes) × ~24 per topic × ~65 topics ≈ **2.3 MB raw / ~0.5 MB compressed in the APK**. The CI gate caps Core Pool content at **1.0 MB compressed**. |
| **Refresh cadence** | A new Core Pool release normally ships with a new APK or EAS build. Between builds, fixes arrive through **patch packs** (2B.7). `expo-updates` (OTA) is **not installed**. Adding it is a separate decision and is not needed for this plan. |

### 2B.4 Access control for bundled content

Bundling the questions does not grant access. The client and server apply the same rule:

| Check | Offline (client, provisional) | On sync (server, authoritative) |
|---|---|---|
| Enrolled in the class | Cached `/auth/profile/` plus the class cache | `Enrollment` at the attempt start time |
| Topic released (module published, term unlocked, schedule passed) | Cached `my-lesson-modules` response (same-user, `serverReads` cache) | `require_quest_access` through the module's `LessonItem` linking to the Core Pool quest |
| Prerequisites met | Cached availability | `availability.prerequisite_status` |
| Item not revoked | Revocation list from the last status sync | `Problem.revoked_at` |

**How teachers use the Core Pool:** in the Curriculum workspace, "Add SINAG adaptive practice" creates a normal `LessonItem(type='activity')` whose `quest` is the Core Pool quest for that topic. Every existing release rule (publish toggle, term lock, prerequisites, overrides) works unchanged, and teachers can turn the Core Pool off for a module by unpublishing that item.

If the cache shows the topic as **locked or unknown** (for example, a fresh install that has never synced), the Core Pool for that topic stays locked. The student sees "Connect once to unlock your class topics."

### 2B.5 Offline-started attempts (Decision D6)

Today the server must issue the attempt ID and event IDs while online. The existing client test asserts "No fabricated ID when pool is empty". The Core Pool needs a second, explicitly marked path:

| Path | Attempt ID | Deadline | Topic P(L) | Micro-skill BKT, XP |
|---|---|---|---|---|
| **Online-started** (default whenever a connection exists at start) | Server-issued via `POST /quests/{id}/start/` | Server deadline | ✅ Eligible (normal evidence policy) | ✅ |
| **Offline-started** | Client UUIDv4 with `origin='offline_started'` | None (untimed) | ✅ **Eligible (D6)**, under the same independent-only, family-exposure and D4 Fast-Track rules | ✅ (server-confirmed on sync) |

**Sync contract** (new endpoint `POST /api/v1/adaptive/offline-attempts/`, sent through the existing outbox **before** that attempt's interaction events):
1. The server creates `QuestAttempt(origin='offline_started', client_started_at=claim, started_at=server_now)` with the **client UUID** after checking current enrollment and access. The `event_id` and `payload_hash` contract makes it idempotent.
2. Claims older than **14 days** are rejected (the work is kept on the device as `needs_attention`, same as today's rejection handling).
3. Interactions replay in order, and the server re-runs the tier machine.
4. Evidence: eligible for topic P(L) under the normal policy. Every interaction records `evidence_audit.origin = 'offline_started'` so it can be audited and later re-weighted if the policy ever changes.

> [!WARNING]
> **Accepted trade-off (D6):** an offline start time cannot be verified, so a student could take an offline Core Pool quiz slowly or with outside help, with no deadline. These guards stay in place:
> - Hints, repeated items and previously exposed families are still excluded.
> - Fast-Track still requires a Hard correct answer and 2 distinct families (D4).
> - The server grades everything.
> - Teachers see an **"Offline-started"** tag on the attempt in reports and the remediation view.
> - Elapsed answer timings (`client_provisional`) are kept so unusual patterns can be reviewed.
>
> Teacher-assigned **timed assessments** (non-Core-Pool) still require an online start, as they do today.

### 2B.6 Answer protection for bundled and downloaded packs (D2 refined)

| Item type | Stored on device |
|---|---|
| Text or MCQ direct step, assessment-capable | `pbkdf2_sha256(normalized_answer, salt = item_salt ‖ release_pepper, iterations = 20,000)` |
| Widget direct step, assessment-capable | **No** answer spec. Offline result: "Saved, checked when online". The tier machine treats it as **unknown** and stays at the current tier. |
| Practice or remediation item | Hash **plus** plaintext widget `answer_spec` (needed for offline geometry or graph grading) |

> [!CAUTION]
> Hashing only **raises the effort** needed to read answers. Short numeric answers (for example `"12"`) can still be brute-forced by a determined student who extracts the APK, because the salt and pepper ship inside it. The ~20 k PBKDF2 iterations make one check take ~30–60 ms on a phone. That is fine for normal grading, but it slows mass guessing. The real protections are: the server re-grades everything, mastery requires a Hard item and distinct families (D4), and suspicious patterns are monitored (very fast correct streaks on Hard items, recorded in `client_provisional` timings).

The hashing helpers live in `sinag_backend/api/answer_hashing.py` and `sinag_student/src/lib/adaptive/answerHash.ts`, with shared vectors in `sinag_shared/adaptive/hash_vectors.json`. Normalization must be identical in both, so it reuses the rules of `api/grading.normalize_answer`, ported once and covered by the vectors.

### 2B.7 Revocations and patch packs

- `GET /api/v1/content/core-pool/status/?release=N` returns `{ status, revoked_problem_ids, patch: { url, sha256, problem_ids } | null, min_app_version }`. It is called on app foreground when online, at most every 6 h, through TanStack Query with `staleTime: 6h`.
- **Patch packs** are small downloadable `.sinagpack` files containing replacement or extra problems for release N. They are stored with the existing download store, but **outside** the 3-download user quota (system content). Each patch is capped at 150 KB.
- If `status = 'revoked'` or the app is below `min_app_version`, the Core Pool for that release is disabled and the student is asked to update. Teacher-approved downloads keep working.

### 2B.8 Stage 2B file map

| Area | Files |
|---|---|
| Backend | `sinag_core/models.py` (`ContentPackRelease`, new fields), `migrations/0043_core_pool_releases.py`, `management/commands/build_core_pool.py`, `api/core_pool_views.py` (status, patch), `api/offline_attempts.py`, `api/answer_hashing.py`, `api/completion.py` (offline-started path), `api/tests_core_pool.py` |
| Student app | `metro.config.js` (`.sinagpack` asset extension), `assets/core_pool/*`, `src/lib/content/corePool.ts`, `src/lib/content/sourceResolver.ts`, `src/lib/adaptive/answerHash.ts`, `src/lib/offlineSync.ts` (offline-attempt envelope ordered before its events), `scripts/test-core-pool.cjs` |
| Teacher app | `sinag_shared/TeacherClassWorkspace.tsx`: "Add SINAG adaptive practice" action per module |
| Shared | `sinag_shared/adaptive/hash_vectors.json` |

---

## Stage 3: Offline Open-Source Asset Bundling, Sandboxed WebView Bridge & SVG Scratchpad

### 3.1 Library inventory and licences

| Library | Role | Licence | Shipped as |
|---|---|---|---|
| JSXGraph (`jsxgraph/jsxgraph`) | Geometry, Cartesian, number line, Venn, tree, trig, circle, 3D/net | **LGPL-3.0 or MIT (dual)**. We take the **MIT** option | Copied asset `jsxgraphcore.js`, `jsxgraph.css` |
| KaTeX (`KaTeX/KaTeX`) | Static LaTeX rendering | MIT | `katex.min.js`, `katex.min.css`, shared `fonts/*.woff2` |
| MathLive (`arnog/mathlive`) | Math input field and virtual keyboard | MIT | `mathlive.min.js` (fonts redirected to the shared folder, sounds disabled) |
| react-native-webview | Sandboxed host | MIT | Native module (`npx expo install`) |
| react-native-gifted-charts | Native statistical charts | MIT | JS dependency plus a gradient peer (`expo-linear-gradient`) |
| react-native-svg | Scratchpad and lightweight figures | MIT | **Already installed (15.15.4)** |

### 3.2 Install and supply-chain procedure (to run in Phase 5, not now)

```
# native modules: let Expo pick SDK-57-compatible versions
npx expo install react-native-webview expo-linear-gradient
npm install react-native-gifted-charts
# web engines: sources only, copied into assets, never imported by RN code
npm install --save-dev jsxgraph katex mathlive
npm audit --omit=dev
npm audit                       # review dev-tool advisories separately
npx license-checker --production --onlyAllow "MIT;ISC;BSD-2-Clause;BSD-3-Clause;Apache-2.0;0BSD"
```

- Pin exact versions (no `^`) for `jsxgraph`, `katex`, `mathlive`. Record SHA-256 of every copied file in `assets/math_engine/manifest.json`.
- ESLint `no-restricted-imports` for `jsxgraph`, `katex`, `mathlive` in `src/**`, so Metro never bundles them.
- Updating these libraries is a deliberate PR that regenerates the manifest. Never auto-update them.

### 3.3 Asset layout and build pipeline

```
sinag_student/
├─ assets/math_engine/                 # committed source of truth
│  ├─ index.html                       # single multi-mode host page + CSP
│  ├─ bridge.js                        # message protocol (validated, versioned)
│  ├─ modes/{geometry,cartesian,numberline,venn,tree,trig,circle,solid3d,mathinput}.js
│  ├─ engine.css
│  ├─ vendor/                          # generated by script, not hand-edited
│  │  ├─ jsxgraphcore.js  jsxgraph.css
│  │  ├─ katex.min.js     katex.min.css
│  │  └─ mathlive.min.js
│  ├─ fonts/*.woff2                    # KaTeX woff2 only (shared with MathLive)
│  └─ manifest.json                    # versions + SHA-256 + byte sizes
├─ scripts/build-math-engine.mjs       # copy vendor, strip .ttf/.woff, rewrite font URLs, write manifest
├─ scripts/test-math-engine-size.cjs   # CI gate: fails if budget exceeded
└─ plugins/withMathEngineAssets.js     # Expo config plugin (withDangerousMod) → android/app/src/main/assets/math_engine/
```

- `app.json` → `"plugins": ["./plugins/withMathEngineAssets"]`.
- **Teacher app:** the same plugin and assets go under `sinag_teacher`, so teachers can preview widgets in the Review Queue. Move the assets to `sinag_shared/math_engine/` and point both plugins at that folder.
- **iOS (secondary):** the plugin copies the folder into the app bundle, loaded with `allowingReadAccessToURL`.
- **Web (dev only):** `MathEngineView.web.tsx` uses a sandboxed `<iframe sandbox="allow-scripts">`, because `react-native-webview` does not run on react-native-web.

### 3.4 APK size budget (estimates, to be measured in the Phase 0 spike)

| Item | Raw | Inside APK (deflated) |
|---|---|---|
| jsxgraphcore.js + css | ~0.8–1.0 MB | ~0.20–0.28 MB |
| katex.min.js + css | ~0.30 MB | ~0.08 MB |
| mathlive.min.js | ~0.8–1.0 MB | ~0.22–0.30 MB |
| fonts (.woff2, already compressed) | ~0.30 MB | ~0.30 MB |
| index.html, bridge, modes | ~0.05 MB | ~0.02 MB |
| react-native-webview native code | — | ~0.10–0.20 MB |
| gifted-charts + linear-gradient | ~0.15 MB | ~0.05 MB (in the Hermes bundle) |
| Scratchpad (react-native-svg already present) | 0 | 0 |
| **Estimated total (visual engine)** | **~2.4–2.8 MB raw** | **~1.0–1.3 MB APK delta** |
| Bundled Core Pool content (Stage 2B, separate budget) | ~2.3 MB raw | ~0.5 MB (CI cap 1.0 MB) |
| **Combined upgrade total** | | **~1.5–1.8 MB** (CI gate 2.5 MB engine + 1.0 MB content) |

> [!NOTE]
> The figure above JSXGraph's "~180–550 KB" refers to the gzipped size. The minified file on disk is larger. The **< 2.5 MB APK delta** target looks achievable, but it is **only verified** once `apkanalyzer apk compare` runs on before/after release builds (Stage 5). The CI gate fails above 2.5 MB for the engine and above 1.0 MB for Core Pool content.

#### Size note (D7 declined)
Metro bundles only images that the code actually `require()`s, so the ~19 MB of **unreferenced** variants in `assets/images/` do not reach the APK. Per D7, all artwork, including the ~10.7 MB of referenced shop, leaderboard, splash and streak PNGs, **stays exactly as it is**. The math engine and Core Pool must therefore meet their own CI budgets (2.5 MB and 1.0 MB) without offsetting savings elsewhere.

### 3.5 WebView hardening (`src/components/visual/MathEngineView.tsx`)

| Setting | Value | Why |
|---|---|---|
| `source` | `{ uri: 'file:///android_asset/math_engine/index.html' }` | Offline, no network |
| `originWhitelist` | `['file://*']` | |
| `allowFileAccess` | `true` | Needed for the asset URL |
| `allowFileAccessFromFileURLs` | `false` | Page JS cannot read other file URLs |
| `allowUniversalAccessFromFileURLs` | `false` | No cross-origin from file scheme |
| `onShouldStartLoadWithRequest` | Allow only `file:///android_asset/math_engine/` | Blocks navigation and `javascript:` |
| `setSupportMultipleWindows` | `false` | No popups |
| `javaScriptCanOpenWindowsAutomatically` | `false` | |
| `mixedContentMode` | `'never'` | |
| `domStorageEnabled` | `false` | State lives in RN, not WebView storage |
| `cacheEnabled` | `false` | Local assets only |
| `geolocationEnabled`, `allowsFullscreenVideo`, `mediaPlaybackRequiresUserAction` | off / off / true | Smallest possible surface |
| `textZoom` | `100` | Stable layout across user font settings |
| `onRenderProcessGone` | Remount and restore the last `STATE_CHANGED` snapshot | Low-RAM renderer kills |
| `androidLayerType` | `'hardware'` | Smooth drags |
| Content-Security-Policy (`index.html` meta) | `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'` | Defence in depth |

**Content safety:**
- Teacher or AI widget labels are inserted with `textContent` only. JSXGraph text elements use `display:'internal'`, no HTML parsing.
- KaTeX runs with `trust:false`, `maxSize:10`, `maxExpand:500`, `strict:'warn'`.
- The backend rejects LaTeX containing `\href`, `\url`, `\includegraphics`, `\htmlClass` or `\html…` before publication.

### 3.6 Bridge protocol (`src/components/visual/bridge.ts` ↔ `assets/math_engine/bridge.js`)

Envelope: `{ v: 1, nonce: string, seq: number, type: string, payload: object }`
- Each mount generates a fresh `nonce`. Messages with a stale nonce or a non-increasing `seq` are dropped.
- Inbound size cap is 64 KB. Every `type` has a strict schema validator on **both** sides. Unknown types are ignored and logged.
- RN → Web always uses `injectJavaScript('window.SINAG.receive(' + JSON.stringify(envelope) + '); true;')`. **JSON-serialized only, never string-concatenated.**

| Direction | Type | Payload |
|---|---|---|
| RN → Web | `INIT` | `{ mode, config, theme, readOnly, locale }` |
| RN → Web | `SET_STATE` | Restore a snapshot (after remount or resume) |
| RN → Web | `REQUEST_ANSWER` | Ask the board to serialize the gradable answer |
| RN → Web | `SET_READONLY` / `RESET` / `DESTROY` | Lifecycle |
| Web → RN | `READY` | `{ engineVersion, manifestHash, initMs }` |
| Web → RN | `STATE_CHANGED` | Debounced 150 ms, for restore and autosave |
| Web → RN | `ANSWER` | Structured answer, e.g. `{ kind:'line', points:[[0,-1],[1,1]] }` |
| Web → RN | `MATH_INPUT` | `{ latex, asciiMath }` from MathLive |
| Web → RN | `PERF` | `{ fpsP50, fpsP5, longTasks }` (sampled, dev builds only) |
| Web → RN | `ERROR` | `{ code, message }` (no stack traces in release builds) |

### 3.7 Single-WebView-Per-Screen rule
- `quest/adaptive.tsx` and `quest/quiz.tsx` mount **one** `MathEngineView` per screen, kept alive across steps. Steps change through `INIT`/`SET_STATE`, never through remounts. The view is **pre-warmed** during the existing "Preparing your quest…" loading state.
- **Lists never host WebViews**: victory review, `review.tsx`, analytics and the teacher Review Queue list use `latexToReadable()` plain text. Tapping a row opens **one** detail sheet with a single engine.
- Enforcement: a lint test (`scripts/test-native-layout.cjs` extension) fails if `MathEngineView` appears inside a `renderItem`.

### 3.8 SVG Scratchpad overlay (`src/components/visual/ScratchpadOverlay.tsx`)

This replaces the current text-only `ScratchpadModal.tsx`.

| Concern | Design |
|---|---|
| Rendering | `react-native-svg` `<Path>`. The **live stroke** uses `react-native-reanimated` `useAnimatedProps` on `d`, driven by a `react-native-gesture-handler` Pan gesture (both libraries already installed), so finger drawing never re-renders React on the JS thread. Completed strokes are committed as static, memoized paths. |
| Tools | Pen (3 colours), highlighter (40% opacity, wide), stroke eraser (hit test on simplified points), undo/redo stacks (cap 50), clear (with confirm), grid toggle (SVG `<Pattern>`). |
| Simplification | Ramer–Douglas–Peucker (ε = 1.5 px) on stroke end (`src/components/visual/scratchpad/strokes.ts`). Cap of 300 strokes; beyond that, the oldest strokes merge into a single path. |
| Touch routing | A **Draw / Interact** toggle. In Interact mode the overlay sets `pointerEvents="none"` so the graph receives touches. In Draw mode the overlay captures touches. This avoids accidentally dragging a vertex while writing. |
| Persistence | In memory per `attempt_id + step_id`, with optional AsyncStorage autosave. **Never submitted or graded** (keeps the current "private working notes" promise). |
| Cost | No new dependency, 0 MB added. |

### 3.8A Math workspace revision — approved plan, 2026-11-03

**Status: planned, not implemented.** This revision addresses physical-phone feedback and refines the overlay-only scratchpad design above. Complete and verify it locally before shared-environment rollout; do not change Supabase as part of this work.

The current scratchpad offers drawing only. Question-specific visual modes are separate, and mathematical input is not a standalone calculator. The reported filled-triangle grid is a rendering defect, not a graph. The prepared Angle Pairs Core Pool uses multiple-choice questions; its topic name does not imply an interactive geometry board.

#### Intended experience

- **Working paper (default):** a dedicated sheet with a soft opaque paper background, compact expandable question reference, pen/highlighter/eraser, undo/redo, clear confirmation and optional light square grid. Keep navigation and answer controls readable. Preserve private notes per account, attempt and step, including close/reopen and restart. Never grade or submit strokes.
- **Annotate question (optional):** retain transparent annotation as an explicitly selected mode, with clear Draw/Interact touch routing. It is no longer the only/default working space.
- **Question tools:** expose the current question's configured graph, geometry board or mathematical keypad with a clear name, loading/error state and numeric alternative. Only this question-bound tool may update its answer. Do not imply that an ordinary MCQ has an interactive diagram.
- **Explore tools:** a separate, clearly labeled area for free graphing and geometry exploration. Exploratory changes must never submit an answer, change mastery or award XP. Reuse validated visual modes with bounded inputs and offline assets.
- **Calculator:** an explicit new standalone capability, separate from mathematical answer entry. Design its supported operations and safe expression evaluation before coding. Teacher-controlled availability during assessments must be enforced by an authoritative policy and reflected in offline packs; do not silently enable it in existing assessments. Do not claim that a client restriction prevents external calculator use.
- **Local demonstration activities:** clearly labeled synthetic visual examples for the implemented modes, including graphs, angles and math input, so manual testing does not depend on live AI generation. Keep demonstrations separate from official curriculum and mastery-bearing assessments; never silently substitute them when generation fails.

#### Execution order and gates

1. **P0 — Grid repair and accurate labels.** Diagnose/fix filled triangles on Android; confirm the grid is thin square lines at different screen sizes and does not obscure content. Distinguish drawing, diagrams, interactive tools and calculator labels.
2. **P0 — Reproducible native test setup.** Prepare current local native builds and explicit visual demonstrations. Verify bundled assets, owner-scoped grants and first-start-offline behavior. In parallel, resolve missing local RAG context and actionable AI job errors from the Phase 8 feedback.
3. **P1 — Working-paper layout.** Review a small layout proposal before implementation, then build the dedicated sheet and optional annotation mode. Preserve safe areas, readable controls, account isolation and existing saved notes; do not silently erase or misalign earlier drawings.
4. **P1 — Question-tool integration.** Trace student entry points and implement a clear tool switcher. Verify handles/keypads update the intended answer, read-only states are labeled, and Draw mode cannot accidentally move graph handles.
5. **P2 — Exploration and calculator.** Specify free-tool scope and teacher policy, then implement with bounded safe parsing and no answer-key access. Define offline behavior for unavailable/stale policy and test it explicitly. Teacher setup must be understandable without editing widget JSON.
6. **Acceptance — Real-device walkthrough.** Test normal questions, all visual modes, private working paper, restart/account switch, offline reconciliation, TalkBack, large text, renderer recovery and the deferred 3 GB device. Check both student usage and teacher permission/preview flows. Record failures honestly before rollout sign-off.

**Architecture constraints:** preserve the single-WebView-per-screen rule. Switch modes/state in the existing persistent host, or suspend the previous host before opening another workspace; do not mount duplicate engines in sheets or list items. Keep scratchpad rendering native SVG. Separate exploratory state from graded question state, retain private answer-spec boundaries, and keep confirmed credit server-authoritative.

**Done means:** the Android grid renders correctly; working paper is usable without covering the question controls; relevant question tools are discoverable and interactive; exploration cannot affect grades; calculator policy behaves consistently online/offline; demonstrations are clearly non-curriculum; and automated plus physical-device receipts are recorded. Existing feature-phase test passes alone do not close these new items.

### 3.9 Offline grading and answer-key exposure (Decision D2)

| Pack type | What ships on device | Local feedback | Authoritative |
|---|---|---|---|
| Assessment-adaptive (Core Pool or teacher pack) | Per-item salted **PBKDF2** hashes of canonical answers (2B.6). **No** regexes and **no** widget answer specs | Exact-match provisional only. Widget answers show "Saved, checking when online" | Server |
| Practice-adaptive / remediation | Hashes **plus** widget `answer_spec` (needed for offline geometry or graph checks) | Full provisional grading | Server |

Graders are mirrored in `src/lib/visual/graders/*.ts` and `sinag_backend/api/visual_grading.py`. They share the vector file `sinag_shared/adaptive/grader_vectors.json` (point-on-line tolerance, slope from two points, parabola vertex, region shading sample points, angle measure ± 1°, polygon interior sum, circle centre and radius, Venn region set, number-line interval endpoints and open/closed state).

---

## Stage 4: Curriculum Visual Mode Mapping & Teacher AI Co-Pilot JSON Schema

### 4.1 Visual modes

| Mode | Engine | Interactions | Grader kind |
|---|---|---|---|
| `geometry` | JSXGraph | Draggable vertices, angle arcs, rotatable protractor, compass/straightedge constructions, congruence/similarity marks | `angle`, `polygon`, `construction`, `congruence` |
| `cartesian` | JSXGraph | Plot points, draw or drag lines, parabolas, circles; half-plane shading; dashed/solid boundary toggle; transformation handles | `point`, `line`, `parabola`, `circle`, `region`, `transform`, `intersection` |
| `number_line` | JSXGraph 1D | Place points, open/closed endpoints, intervals, irrational approximations | `point1d`, `interval` |
| `venn` | JSXGraph | Tap regions to shade, 2 or 3 sets | `venn_regions` |
| `tree` | JSXGraph | Build or label probability tree branches | `tree_outcomes` |
| `trig` | JSXGraph | Right-triangle builder, angle of elevation/depression scene, ratio labelling | `trig_ratio`, `angle` |
| `circle` | JSXGraph | Central/inscribed angles, arcs, chords, secants, tangents, sectors | `arc`, `angle`, `sector` |
| `solid3d` | JSXGraph View3D / nets | Rotate solids, unfold nets, label dimensions | `dimension`, `net_match` |
| `math_input` | KaTeX + MathLive | Fractions, exponents, radicals, inequalities, trig functions, scientific notation | `expression` (symbolic equivalence via **mathjs**, already installed) |
| `chart` | Gifted Charts (native) | Read or complete bar, line, pie and box plots, histograms, ogives | `value_read`, `chart_complete` |
| `stem_leaf` / `outcome_grid` | Native RN + SVG | Fill stem-and-leaf rows, tap sample-space cells | `table_cells` |
| `scratchpad` | RN SVG overlay | Always available, never graded | — |

### 4.2 Grade 7–10 trimester mapping

> [!NOTE]
> Topic names follow the list you provided. Before seeding, check each `Skill.deped_code` against the official **MATATAG Mathematics Curriculum Guide**. Micro-skill codes below are examples (2 per topic). Every topic needs 4–8 codes in the seed file `sinag_backend/sinag_core/fixtures/matatag_microskills.json`.

#### Grade 7
| Term | Topic | Mode(s) | Example micro-skills |
|---|---|---|---|
| T1 | Polygons (5, 6, 8, 10 sides) | geometry | `g7_t1_polygons_classify_regular`, `g7_t1_polygons_name_by_sides` |
| T1 | Polygon angles | geometry (+protractor) | `g7_t1_polygons_interior_angle_sum`, `g7_t1_polygons_exterior_angle` |
| T1 | Angle pairs | geometry | `g7_t1_angles_complementary`, `g7_t1_angles_vertical` |
| T1 | Unit conversions | math_input + scratchpad | `g7_t1_units_metric_convert`, `g7_t1_units_compound_rate` |
| T1 | Percentages | math_input | `g7_t1_percent_of_quantity`, `g7_t1_percent_increase` |
| T1 | Financial planning | math_input | `g7_t1_finance_budget_allocation`, `g7_t1_finance_savings_goal` |
| T1 | Rates & speed | math_input | `g7_t1_rates_unit_rate`, `g7_t1_rates_distance_time` |
| T1 | Rational numbers | number_line | `g7_t1_rational_order`, `g7_t1_rational_locate` |
| T1 | Roots & irrational numbers | number_line + math_input | `g7_t1_roots_estimate_between`, `g7_t1_irrational_classify` |
| T2 | Volumes of solids (cylinder, square/rectangular pyramid) | solid3d | `g7_t2_volume_cylinder`, `g7_t2_volume_pyramid` |
| T2 | Data collection & graphs (pie, bar, line, stem-and-leaf) | chart, stem_leaf | `g7_t2_stats_read_bar`, `g7_t2_stats_build_stem_leaf` |
| T2 | Sets & Venn diagrams | venn | `g7_t2_sets_union_shade`, `g7_t2_sets_complement` |
| T2 | Integers | number_line + math_input | `g7_t2_integers_add_signs`, `g7_t2_integers_multiply_signs` |
| T3 | GEMDAS & absolute value | math_input | `g7_t3_gemdas_order`, `g7_t3_absolute_value_eval` |
| T3 | Algebraic expressions | math_input | `g7_t3_algebra_combine_like_terms`, `g7_t3_algebra_evaluate` |
| T3 | Linear equations in 1 variable | math_input | `g7_t3_linear_isolate_variable`, `g7_t3_linear_two_step` |
| T3 | Formulas & scientific notation | math_input | `g7_t3_sci_notation_convert`, `g7_t3_formula_rearrange` |
| T3 | Experimental probability (coins, dice, spinners) | outcome_grid + chart | `g7_t3_prob_relative_frequency`, `g7_t3_prob_sample_space` |

#### Grade 8
| Term | Topic | Mode(s) | Example micro-skills |
|---|---|---|---|
| T1 | Measures of central tendency | math_input + chart | `g8_t1_stats_mean`, `g8_t1_stats_median_even` |
| T1 | Polynomial operations | math_input | `g8_t1_poly_add_subtract`, `g8_t1_poly_multiply` |
| T1 | Special products & factoring | math_input | `g8_t1_factor_gcf`, `g8_t1_factor_difference_squares` |
| T1 | Rational algebraic expressions | math_input | `g8_t1_rae_simplify`, `g8_t1_rae_add_unlike` |
| T1 | Sequences | math_input | `g8_t1_seq_arithmetic_nth`, `g8_t1_seq_geometric_ratio` |
| T1 | Cartesian coordinate system (distance, midpoint) | cartesian | `g8_t1_coord_plot_point`, `g8_t1_coord_distance_formula` |
| T2 | Volumes of pyramids, cones, spheres | solid3d | `g8_t2_volume_cone`, `g8_t2_volume_sphere` |
| T2 | Pythagorean theorem | geometry (right-triangle builder) | `g8_t2_pythag_find_hypotenuse`, `g8_t2_pythag_find_leg` |
| T2 | Triangle inequalities | geometry | `g8_t2_tri_ineq_possible_sides`, `g8_t2_tri_ineq_angle_side_order` |
| T2 | Consumer mathematics | math_input | `g8_t2_consumer_discount`, `g8_t2_consumer_markup` |
| T2 | Linear equations & inequalities in 1 variable | math_input + number_line | `g8_t2_ineq_solve`, `g8_t2_ineq_graph_interval` |
| T2 | Slope & equation of a line | cartesian | `g8_t2_slope_two_points`, `g8_t2_line_slope_intercept_form` |
| T3 | Graphing linear equations in 2 variables | cartesian | `g8_t3_graph_line_from_equation`, `g8_t3_intercepts` |
| T3 | Systems of linear equations | cartesian | `g8_t3_system_intersection`, `g8_t3_system_classify` |
| T3 | Linear inequalities in 2 variables | cartesian (region) | `g8_t3_ineq2_boundary_type`, `g8_t3_ineq2_shade_half_plane` |
| T3 | Measures of variability | math_input + chart | `g8_t3_var_range`, `g8_t3_var_standard_deviation` |
| T3 | Counting principle & probability | tree | `g8_t3_count_fundamental_principle`, `g8_t3_prob_tree_outcomes` |

#### Grade 9
| Term | Topic | Mode(s) | Example micro-skills |
|---|---|---|---|
| T1 | Geometric constructions | geometry (construction) | `g9_t1_construct_perp_bisector`, `g9_t1_construct_parallel` |
| T1 | Parallel lines & transversals | geometry | `g9_t1_transversal_alternate_interior`, `g9_t1_transversal_corresponding` |
| T1 | Properties of quadrilaterals | geometry | `g9_t1_quad_classify`, `g9_t1_quad_diagonal_properties` |
| T1 | Relations & functions | cartesian | `g9_t1_func_vertical_line_test`, `g9_t1_func_domain_range` |
| T1 | Piecewise/linear functions | cartesian | `g9_t1_piecewise_evaluate`, `g9_t1_piecewise_graph` |
| T2 | Quadrilateral theorems | geometry | `g9_t2_quad_parallelogram_theorem`, `g9_t2_quad_trapezoid_midsegment` |
| T2 | Triangle congruence (SSS/SAS/ASA/AAS/HL, CPCTC) | geometry | `g9_t2_congruence_identify_postulate`, `g9_t2_congruence_cpctc` |
| T2 | Similarity (AA/SAS/SSS) | geometry | `g9_t2_similarity_aa`, `g9_t2_similarity_scale_factor` |
| T2 | Variation | math_input | `g9_t2_variation_direct`, `g9_t2_variation_inverse` |
| T2 | Quadratic equations | math_input | `g9_t2_quad_eq_factoring`, `g9_t2_quad_eq_formula` |
| T2 | Quadratic functions | cartesian (parabola) | `g9_t2_quad_fn_vertex`, `g9_t2_quad_fn_axis_symmetry` |
| T3 | Triangle theorems | geometry | `g9_t3_tri_midline_theorem`, `g9_t3_tri_proportionality` |
| T3 | Special right triangles | trig | `g9_t3_special_45_45_90`, `g9_t3_special_30_60_90` |
| T3 | Right-triangle trigonometry | trig | `g9_t3_trig_six_ratios`, `g9_t3_trig_elevation_depression` |
| T3 | Statistical data analysis | chart | `g9_t3_stats_interpret_distribution`, `g9_t3_stats_compare_sets` |
| T3 | Compound probability | tree + outcome_grid | `g9_t3_prob_compound_independent`, `g9_t3_prob_compound_or` |

#### Grade 10
| Term | Topic | Mode(s) | Example micro-skills |
|---|---|---|---|
| T1 | Oblique triangles (Law of Sines/Cosines) | geometry + trig | `g10_t1_law_of_sines`, `g10_t1_law_of_cosines` |
| T1 | Geometric transformations | cartesian (transform) | `g10_t1_transform_translate`, `g10_t1_transform_rotate_90` |
| T1 | Quadratic inequalities (1 and 2 variables) | number_line + cartesian | `g10_t1_quad_ineq_intervals`, `g10_t1_quad_ineq_region` |
| T1 | Absolute value equations & inequalities | number_line + math_input | `g10_t1_abs_eq_two_cases`, `g10_t1_abs_ineq_interval` |
| T1 | Measures of position (quartiles, deciles, percentiles, IQR) | chart + math_input | `g10_t1_position_quartile`, `g10_t1_position_iqr` |
| T1 | Statistical plots (box-and-whisker, cumulative histogram, ogive) | chart + SVG | `g10_t1_plot_box_whisker`, `g10_t1_plot_ogive_read` |
| T2 | Rational exponents & radicals | math_input | `g10_t2_rational_exponent_convert`, `g10_t2_radical_simplify` |
| T2 | Nature of quadratic roots (discriminant) | math_input | `g10_t2_discriminant_compute`, `g10_t2_discriminant_classify` |
| T2 | Equations reducible to quadratics | math_input | `g10_t2_reducible_substitution`, `g10_t2_reducible_rational_eq` |
| T2 | Coordinate geometry of circles | cartesian (circle) | `g10_t2_circle_center_radius_form`, `g10_t2_circle_general_to_standard` |
| T3 | Financial mathematics (simple/compound interest, depreciation) | math_input | `g10_t3_finance_compound_interest`, `g10_t3_finance_depreciation` |
| T3 | Circle theorems (central, inscribed, intercepted arcs) | circle | `g10_t3_circle_inscribed_angle`, `g10_t3_circle_central_angle` |
| T3 | Chords, secants, tangents | circle | `g10_t3_circle_tangent_radius`, `g10_t3_circle_secant_angle` |
| T3 | Sectors & segments (area, arc length) | circle | `g10_t3_circle_arc_length`, `g10_t3_circle_sector_area` |
| T3 | Probability of events (mutually/non-mutually exclusive, independent/dependent, conditional) | tree + outcome_grid + venn | `g10_t3_prob_conditional`, `g10_t3_prob_mutually_exclusive` |

**Rollout priority by coverage:** `math_input` (~40% of topics), then `cartesian` (~20%), `geometry` (~18%), `chart`, `number_line`, and finally `circle`/`trig`/`tree`/`venn`/`solid3d`/`outcome_grid`.

### 4.3 `visual_widget_config` JSON contract (`sinag_backend/api/widget_schema.py`)

Draft 2020-12 schema outline. One schema per mode, chosen by `mode`:

```json
{
  "$id": "sinag://widget/v1",
  "type": "object",
  "required": ["schema_version", "mode"],
  "properties": {
    "schema_version": { "const": 1 },
    "mode": { "enum": ["geometry","cartesian","number_line","venn","tree","trig","circle","solid3d","math_input","chart","stem_leaf","outcome_grid"] },
    "board": {
      "type": "object",
      "properties": {
        "bbox": { "type": "array", "items": { "type": "number" }, "minItems": 4, "maxItems": 4 },
        "grid": { "type": "boolean" }, "axis": { "type": "boolean" },
        "snap_to_grid": { "type": "boolean" }, "snap_size": { "type": "number", "exclusiveMinimum": 0 }
      }
    },
    "givens": { "type": "array", "maxItems": 40, "items": { "$ref": "#/$defs/element" } },
    "student_tools": { "type": "array", "items": { "enum": ["point","line","segment","ray","circle","polygon","protractor","compass","shade_region","toggle_boundary","drag_vertex","transform_handle","venn_region","tree_branch","keypad"] } },
    "keypad_layout": { "enum": ["basic","fractions","exponents_radicals","inequalities","trigonometry","scientific_notation"] },
    "readonly": { "type": "boolean" },
    "accessibility": {
      "type": "object", "required": ["alt_text"],
      "properties": { "alt_text": { "type": "string", "maxLength": 400 }, "numeric_fallback": { "type": "boolean" } }
    }
  },
  "additionalProperties": false,
  "$defs": {
    "element": {
      "type": "object", "required": ["type","id"],
      "properties": {
        "type": { "enum": ["point","line","segment","circle","polygon","angle","arc","function_graph","label","set","branch","bar","slice"] },
        "id": { "type": "string", "pattern": "^[a-z][a-z0-9_]{0,23}$" },
        "coords": { "type": "array", "items": { "type": "number" } },
        "refs": { "type": "array", "items": { "type": "string" } },
        "expr": { "type": "string", "maxLength": 120, "pattern": "^[0-9x\\s\\+\\-\\*\\/\\^\\(\\)\\.]+$" },
        "label": { "type": "string", "maxLength": 40 },
        "fixed": { "type": "boolean" }
      },
      "additionalProperties": false
    }
  }
}
```

**Server rules on top of the schema:**
- Board element count ≤ 40. Function `expr` comes from a whitelisted grammar and is parsed by mathjs/sympy, never `eval`.
- Every gradable direct step in a widget problem needs an `answer_spec` whose `kind` matches the mode.
- `accessibility.alt_text` is required, and `numeric_fallback = true` is required for gradable widgets (the student can type coordinates or values instead of dragging).

### 4.4 Teacher AI Co-Pilot output schema (tiered pools)

Adds `rag_engine/utils.generate_tiered_pool` alongside the fixed generator and extends `verification_engine/publication.normalized_payload`. New action: **"Generate tiered pool"** (Easy × n, Medium × n, Hard × n, n ≤ 5 per call to stay within the existing 60/hour throttle).

```json
{
  "schema": "sinag://ai/tiered-pool/v1",
  "skill_id": "uuid",
  "quest_name": "Slope and intercept",
  "per_tier": 1,
  "problems": [
    {
      "difficulty_tier": "medium",
      "family_id": "slope_from_points_a",
      "problem_text": "Find the equation of the line through (1, 3) and (3, 7).",
      "visual_widget_config": { "schema_version": 1, "mode": "cartesian", "response_kind": "line", "accessibility": { "alt_text": "Empty coordinate plane", "numeric_fallback": true } },
      "direct_step": {
        "instruction": "Draw or type the line.",
        "step_type": "widget",
        "micro_skill_code": "g8_t2_line_slope_intercept_form",
        "answer_spec": { "kind": "line", "expected": { "slope": 2, "intercept": 1 }, "tolerance": 0.05 },
        "answer_plain": "",
        "fallback": { "answer_plain": "y = 2x + 1", "options": [] },
        "expected_display": "y = 2x + 1"
      },
      "scaffold_steps": [
        { "instruction": "Compute the slope m.", "step_type": "text_input", "micro_skill_code": "g8_t2_slope_two_points", "answer_plain": "2" },
        { "instruction": "Find b using (1, 3).", "step_type": "text_input", "micro_skill_code": "g8_t2_line_slope_intercept_form", "answer_plain": "1" }
      ],
      "provenance": { "sources": ["…retrieval metadata…"] }
    }
  ]
}
```

**Validation and safety:**
- `micro_skill_code` values come from the active topic whitelist (code, name, description) passed to the prompt. Unknown AI tags are stripped to null with a sanitized warning; teacher approval blocks until all tags are valid. The example above shows one problem only; a complete pool requires the requested count in all three tiers. Example codes must be replaced with actual active catalogue codes.
- Tier balance is checked at approval. `family_id` must be unique per pool and at most 64 characters (matching the database). Each problem has one direct step and at most six scaffolds.
- Problems already exposed to any student in the class are filtered out.
- Widget configs and private answer specs are validated against the implemented visual contract. LaTeX is sanitized (3.5). Invalid generated widgets downgrade to safe text/MCQ with a warning; missing fallback answers require teacher repair before approval.
- Async `AIDraftJob(kind=tiered_pool)` output lands in `LessonReviewQueue` as `in_review`. The teacher preview renders through the **single** shared `MathEngineView` (native preview for chart/table modes). Generation never auto-publishes. Review fingerprints, current access, active tags and pool readiness are rechecked at approval.
- **Struggle remediation prompt** (new, `generate_microskill_remediation`): inputs are the micro-skill, the evidence (wrong answers and served items), a grade-locked MATATAG retrieval and the problems to avoid. Outputs are a Step 1 refresher (Markdown) plus four Easy/Medium scaffolded practice problems (two per tier, as implemented in Phase 4), and a Step 2 single new Medium follow-up.

---

## Stage 5: Step-by-Step Execution Checklist, Risk Mitigation & Low-End Android Verification

### 5.1 Phased execution checklist

#### Phase 0: Decisions and spikes (2–3 days)
- [x] All decisions D1–D7 resolved (revision 3).
- [ ] **Size spike:** build a throwaway release APK with the plugin and vendor assets, then run `apkanalyzer apk compare base.apk spike.apk`. Record the real numbers in `output/Visual_Engine_Size_Report.md`.
- [ ] **Cold-start spike:** on a 3 GB device, time WebView cold load vs pre-warmed load of `index.html` with JSXGraph initialised. Report it honestly: a < 100 ms target is realistic only **pre-warmed**; a cold Chromium start on entry-level phones is often 300–800 ms.
- [ ] Draft `sinag_shared/adaptive/bkt_vectors.json` (≥ 40 cases: tiers, MCQ floor, hint policies, Fast-Track gate, demote/promote, selection seeds).

#### Phase 1: Schema (Stage 1)
- [ ] `sinag_core/models.py`: add models and fields.
- [ ] Migrations `0037`–`0042`, then `sqlmigrate` review.
- [ ] Seed `fixtures/matatag_microskills.json` (DepEd code cross-check).
- [ ] `api/tests_adaptive_schema.py`: constraints, partial unique index, backfill.
- [ ] Run `scripts/test_learning_flow.py` (all existing tests green) and `test_learning_flow_postgres.py` on staging.

#### Phase 2: Server adaptive engine (Stage 2)
- [ ] `bkt_engine/tiers.py`: parameter resolver plus policy versions.
- [ ] `bkt_engine/adaptive.py`: pure state-machine functions (`place`, `apply_outcome`, `select_next`, `fast_track_gate`, `is_terminal`).
- [ ] `bkt_engine/views.py`: adaptive branch (replay, served-in-pool check, micro-skill update, struggle detection, bonus, `unlocked_skill_ids`).
- [ ] `api/completion.py`: adaptive `start_attempt` and `finalize_attempt` (terminal reason instead of the all-steps rule).
- [ ] `api/reporting.py`: tier path, micro-skill breakdown and terminal reason in `attempt_report`.
- [ ] `api/tests_adaptive_bkt.py`: vectors parity, promote/demote/scaffold/Fast-Track/handoff, replay idempotency, farming defence.
- [ ] `api/tests_performance.py`: `/bkt/interaction/` query budget ≤ current + 3.

#### Phase 3: Client adaptive runtime and packs
- [ ] `GET /api/v1/quests/{id}/adaptive-pack/` (`api/adaptive_pack.py`): pool, hashed keys, tier parameters, `model_version`, micro-skills, widget configs, `pack_version`.
- [ ] `src/lib/adaptive/{bkt,tierMachine,struggleDetector,localGrader,adaptivePack}.ts`.
- [ ] `src/lib/offlineLearning.ts`: pack storage. Raise download limits after measuring (current: 3 downloads, ~500 KB quota).
- [ ] `src/app/quest/adaptive.tsx`: new runner. Step UI extracted to `src/components/quest/StepCard.tsx` and shared with `quiz.tsx`.
- [ ] `victory.tsx`: tier path, Fast-Track celebration, "skipped N questions", unlock animation hook.
- [ ] `scripts/test-adaptive-bkt.cjs`: the **same** vector file as the Python tests.

#### Phase 3B: Hybrid Core Pool (Stage 2B)
- [ ] Migration `0043_core_pool_releases.py`, `ContentPackRelease`, immutability guard on released steps.
- [ ] Author or review the Core Pool content: ≥ 8 Easy / 8 Medium / 6 Hard per topic, micro-skill tagged. **This is the largest non-code effort in the plan.** Seed it with AI-drafted tiered pools (Phase 7) and send every item through app-admin review.
- [ ] `build_core_pool` command with validation, `.sinagpack` export, manifest and hashes.
- [ ] `metro.config.js` `.sinagpack` asset extension. `src/lib/content/{corePool,sourceResolver}.ts` with LRU of 2 files and SHA-256 verification.
- [ ] `api/answer_hashing.py` and `src/lib/adaptive/answerHash.ts` with shared `hash_vectors.json`.
- [ ] `POST /adaptive/offline-attempts/` and outbox ordering (attempt envelope before events). `test-phase5.cjs` extended for offline-started attempts.
- [ ] `GET /content/core-pool/status/`, revocation skip and patch packs outside the 3-download quota.
- [ ] Teacher: "Add SINAG adaptive practice" in `TeacherClassWorkspace.tsx`.
- [ ] `api/tests_core_pool.py`: immutability, revocation exclusion, offline-started attempts counted under the normal evidence rules (D6) with the `origin` audit tag, 14-day claim window, access through `LessonItem`, idempotent replay.
- [ ] CI content-size gate (≤ 1.0 MB compressed) and cold-start check (no Hermes bundle growth from pools).

#### Phase 4: Struggle and remediation (Stage 2.7–2.8)
- [ ] `api/struggle.py`, `api/struggle_views.py`, `api/ai_jobs.py`, `management/commands/process_ai_jobs.py`.
- [ ] `rag_engine/utils.generate_microskill_remediation`.
- [ ] `api/remediation.py`: `origin='struggle_event'`, micro-skill-aware evidence, adaptive source attempts.
- [ ] Teacher: `sinag_shared/TeacherStruggleAlerts.tsx`, dashboard badge in `TeacherDashboardScreen.tsx`, struggle source in `TeacherRemediationScreen.tsx`, class-reteach suggestion in `TeacherInsights.tsx`. TanStack Query `refetchInterval: 60s` for alerts.
- [ ] Student: `remedial-sandbox.tsx` shows the micro-skill name and Step 1 → Step 2 state.
- [ ] `api/tests_struggle.py`: thresholds, debounce, forged client events, job retry/lease, no AI call inside the submit transaction.

#### Phase 5: Visual engine foundation (Stage 3)
- [ ] Run the installs and audits in 3.2.
- [ ] `scripts/build-math-engine.mjs`, `plugins/withMathEngineAssets.js`, `assets/math_engine/*`, `manifest.json`.
- [ ] `src/components/visual/{MathEngineView,MathEngineView.web,bridge,useMathEngine}.tsx|ts`.
- [ ] `ScratchpadOverlay.tsx` plus `scratchpad/strokes.ts`, replacing `ScratchpadModal.tsx`.
- [ ] `scripts/test-bridge-protocol.cjs` (schema, nonce, seq, size cap, injection safety) and `scripts/test-math-engine-size.cjs` (budget gate).
- [ ] The `math_input` mode ships first (largest coverage).

#### Phase 6: Mode rollout

Wave 6A and Wave 6B local implementation (2026-11-02): all listed visual modes
are implemented. Wave 6B adds circle, trig, tree, venn, solid3d projections/net
views, and native outcome_grid. See `output/SINAG_Phase6B_Visual_Modes_Report_2026-11-02.md`
for the final 259-vector parity, 459-test SQLite, 96-test isolated PostgreSQL,
client/browser/export and size/security receipts. Shared/production data was not
accessed. Local coding gates pass; physical-device performance/accessibility
sign-off and the deferred 3 GB measurement remain open. The combined checklist
below stays open because it includes device sign-off. Phase 7 local implementation is recorded below.

- [ ] Modes in priority order: `cartesian` → `geometry` → `chart`/`stem_leaf` → `number_line` → `circle` → `trig` → `tree` → `venn` → `solid3d` → `outcome_grid`.
- [ ] Each mode needs: the mode JS, a TS grader, a Python grader, grader vectors, a numeric fallback, an alt text check, and device performance sign-off.

#### Phase 7: AI Co-Pilot (Stage 4.4)
- [x] Tiered-pool generation and the existing remediation prompt, plus `normalized_payload` validation.
- [x] Teacher Review Queue widget preview (single engine sheet), editable tier/family/micro-skill fields and visual-to-text/MCQ conversion.
- [x] `api/tests_ai_schema.py`: whitelist enforcement, widget schema, LaTeX sanitizer, exposure filtering, jobs, publication and PostgreSQL races.

Local verification and operational limits: `output/SINAG_Phase7_AI_CoPilot_Report_2026-11-02.md`. Provider responses are mocked in automated tests; no shared/production rollout or Phase 8 pilot activation is included. Live provider quality and physical-device studio sign-off remain separate checks.

#### Phase 8: Hardening and pilot
- [ ] Complete the approved Math workspace revision in Stage 3.8A: grid repair, working paper, question tools, exploration, calculator policy and local visual demonstrations. This is additional usability/integration work identified during manual acceptance.
- [x] Local-only engineering pilot: 276 catalogue micro-skills mapped, Release 2 activated, local class enabled, owner-scoped grant verified.
- [x] Integrated API/worker acceptance, full SQLite/PostgreSQL/client verification, migration lock/backfill audit and rollout runbook. See `output/SINAG_Phase8_Pilot_Closeout_Report_2026-11-02.md` and `PHASE8_ROLLOUT_RUNBOOK.md`.
- [ ] Enable for 1–2 real pilot classes (`adaptive_engine_enabled`) after device/content/staging sign-off and explicit environment authorization. Shared Supabase remains untouched.
- [ ] Monitor `selection_mismatch`, client/server P(L) divergence, struggle-event volume, AI job failure rate.
- [ ] Hold a teacher feedback session, then tune thresholds via `adaptive_config` (no code change needed).

Numerical client P(L) is not currently included in submitted provisional telemetry; live numerical divergence monitoring remains open. Existing client parity/queue checks and local acceptance do not replace physical device testing or real pilot observation.

### 5.2 Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| 1 | Client and server BKT drift | Medium | High | One shared vector file, `client_provisional` audit, divergence dashboard |
| 2 | Fast-Track fires on weak evidence | High without D4 | High | Evidence gate, tier-scaled parameters, minimum items |
| 3 | Answer keys extracted from device | Medium | Medium | Hashed keys, no widget specs in assessment packs, server re-grade |
| 4 | WebView OOM or renderer kill on 3 GB phones | Medium | High | Single WebView, `onRenderProcessGone` restore, element cap, no WebView in lists |
| 5 | APK budget exceeded | Low–Medium | Medium | CI size gate, woff2-only shared fonts, MathLive sounds removed |
| 6 | Interaction latency regresses (struggle and micro-skill work) | Medium | High | Query budget test, AI moved to the job queue, reads served from already-locked rows |
| 7 | AI drafts wrong math or wrong grade level | Medium | High | MATATAG-grounded retrieval, micro-skill whitelist, mandatory teacher review |
| 8 | Alert fatigue for teachers | Medium | Medium | Debounce, class-reteach grouping, `struggle_alerts_enabled` flag |
| 9 | LGPL obligations for JSXGraph | Low | Medium | Use the MIT option of the dual licence and keep the licence file in `vendor/` |
| 10 | XSS through teacher or AI labels in the WebView | Low | High | `textContent`, CSP, KaTeX `trust:false`, LaTeX denylist, schema `additionalProperties:false` |
| 11 | `expo prebuild --clean` drops assets | High without the plugin | High | Config plugin plus a CI check that the asset exists inside the built APK |
| 12 | Accessibility gap for drag-only tasks | Medium | Medium | Required `numeric_fallback`, alt text, TalkBack pass per mode |
| 13 | Migration applied after code deploy (the `0036` incident) | Medium | High | Deploy order: migrate, backend, mobile, plus a startup check that warns on unapplied migrations |
| 14 | A wrong item ships inside the APK Core Pool and cannot be deleted until the next build | Medium | High | `Problem.revoked_at`, status endpoint revocation list, server evidence exclusion, patch packs |
| 15 | Old APKs grade against edited content | Medium | High | Released steps are immutable. Edits create new rows in the next release |
| 16 | Bundled pools bypass teacher release rules | Low | High | Core Pool reached only through a teacher `LessonItem`. Offline access needs a cached "released" status, and the server re-checks on sync |
| 17 | Offline-started attempts inflate mastery (accepted under D6) | Medium | Medium–High | Independent-only evidence, D4 Fast-Track gate, family exposure checks, 14-day claim window, "Offline-started" teacher tag, timing audit in `client_provisional` |
| 18 | Core Pool authoring effort (~1,500 reviewed items for G7–10) is underestimated | High | High | Phase by grade (start with one pilot grade), AI-drafted with mandatory admin review, coverage dashboard in `build_core_pool` |
| 19 | Large JSON pools slow cold start or raise memory | Medium | Medium | `.sinagpack` assets read on demand (never `require`d into Hermes), one grade-term parsed at a time, LRU of 2 |

### 5.3 Low-end Android performance verification plan

**Device matrix:** at least one each of 2–3 GB RAM / Android Go class (e.g. Galaxy A03 Core, Redmi A2), 4 GB mid-low (e.g. Galaxy A05, Redmi 12C), and one mid-range control. Test release builds only (`npx expo run:android --variant release` or an EAS `preview` profile).

| Metric | Target | Tool / command |
|---|---|---|
| APK size delta | ≤ 2.5 MB | `apkanalyzer apk compare` (before/after, same ABI split) |
| Engine pre-warmed ready (`READY.initMs`) | ≤ 100 ms | Bridge `READY` timing |
| Engine cold ready | ≤ 800 ms on 3 GB (report actual) | Bridge timing plus `adb shell am start -W` |
| Graph drag frame rate | P50 ≥ 55 FPS, P5 ≥ 45 FPS | `adb shell dumpsys gfxinfo <pkg> framestats`, Perfetto, bridge `PERF` |
| Scratchpad stroke latency | ≤ 16 ms per frame, no JS-thread work while drawing | Reanimated / Perfetto UI-thread trace |
| WebView memory | ≤ 45 MB PSS added | `adb shell dumpsys meminfo <pkg>` before/after mount |
| Total app PSS during quiz | ≤ 220 MB on a 3 GB device | `dumpsys meminfo` |
| `/bkt/interaction/` server time | p95 ≤ 600 ms against Supabase | `SINAG_PERFORMANCE_LOGS=True`, `scripts/profile_learning_performance.py` extension |
| Renderer-kill recovery | State restored ≤ 1 s, no lost answers | `adb shell am kill` on the renderer / force `onRenderProcessGone` |
| Offline end-to-end | Full adaptive attempt in airplane mode, then sync, then server result equals provisional (or the divergence is explained) | Manual script plus `test-phase5.cjs` extension |

**Regression gates in CI:** `tsc --noEmit` (student and teacher), all `scripts/test-*.cjs`, `scripts/test_learning_flow.py`, the size gate, bridge protocol tests, grader parity vectors, and `npm audit --omit=dev` with no high or critical findings.

> [!NOTE]
> On the last full backend run (`scripts/test_learning_flow.py`), 350 of 351 tests passed. The one failure, `tests_performance_rollout…over_http`, comes from the sandbox blocking the local socket that the test opens (`EACCES` at `teacher-sign-in`). It is not a code regression, but it should be re-run outside the sandbox before Phase 1 starts so the baseline is fully clean.
