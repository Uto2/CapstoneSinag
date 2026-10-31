# SINAG organized ERD table index

83 physical tables / 717 columns / 115 declared foreign keys. Schema verified read-only 29 October 2026.
Every physical table has one full definition. Parent-key cards marked [ref] repeat an existing table for readable connectors.
PDF page 1 is the organized master; page 2 explains the notation. Pages below refer to the full feature definition.

| ID | Exact table name | Columns | FKs | PDF page | Purpose |
| --- | --- | ---: | ---: | ---: | --- |
| T01 | `public.ACHIEVEMENTS` | 5 | 0 | 13 | Configured badges, visual assets and bonus settings; confirmed reward attribution is recorded in the ledger. |
| T02 | `public.CLASSES` | 8 | 1 | 5 | Teacher-owned classes, grade levels, enrollment invitation codes and term release controls. |
| T03 | `public.CURRICULUM_DOCUMENTS` | 7 | 0 | 14 | Grade/domain-tagged text chunks used as retrieval source material. |
| T04 | `public.DOCUMENT_EMBEDDINGS` | 5 | 1 | 14 | One stored embedding vector and model version for each curriculum text chunk. |
| T05 | `public.ENROLLMENTS` | 4 | 2 | 5 | Student membership in a class; one membership for each class/student pair. |
| T06 | `public.HINTS` | 10 | 3 | 7 | Step hints, their costs and optional requesting student, attempt and event attribution. |
| T07 | `public.INTERACTIONS` | 21 | 3 | 9 | Recorded student answers, accepted event receipts, rewards and saved mastery/evidence observations. |
| T08 | `public.LESSON_ITEMS` | 14 | 3 | 6 | Module content such as notes, AI lessons, activities, resources and polls, including review/publication state. |
| T09 | `public.LESSON_ITEM_PROGRESS` | 5 | 2 | 6 | Confirmed student completion of module items and recorded poll choices. |
| T10 | `public.LESSON_MODULES` | 10 | 3 | 6 | Ordered, teacher-owned learning modules inside a class and skill. |
| T11 | `public.LESSON_REVIEW_QUEUE` | 8 | 3 | 11 | Teacher review workflow for generated templates, including decision and escalation state. |
| T12 | `public.LESSON_TEMPLATES` | 13 | 6 | 11 | AI-generated lesson/quiz payloads, teacher approval and optional remediation/publication context. |
| T13 | `public.PROBLEMS` | 7 | 1 | 7 | Quest problems and their optional diagrams and accessible alternatives. |
| T14 | `public.QUEST_LINES` | 8 | 3 | 7 | Reusable quest/question collections; explicit class assignments are stored separately. |
| T15 | `public.QUEST_PROGRESS` | 6 | 3 | 8 | Student participation/submission state for a quest within a class. |
| T16 | `public.SCAFFOLDED_STEPS` | 10 | 2 | 7 | Ordered graded question steps, answer validation patterns, choices and answer-review text. |
| T17 | `public.SCHOOLS` | 5 | 0 | 3 | School identity and location used to scope users and learning records. |
| T18 | `public.SESSIONS` | 6 | 2 | 4 | Recorded SINAG login sessions with school provenance for activity analytics. |
| T19 | `public.SHOP_ITEMS` | 5 | 0 | 13 | Available cosmetic shop products, frontend asset identifiers and XP prices. |
| T20 | `public.SKILLS` | 7 | 1 | 5 | Mathematics skills and their grade, term, curriculum code, domain and optional parent skill. |
| T21 | `public.TELEMETRY_LOGS` | 13 | 1 | 14 | Recorded AI endpoint execution, usage, success and optional cost/school provenance. |
| T22 | `public.USERS` | 29 | 2 | 3 | Django user accounts, school/role membership, account state and gamification profile. This is SINAG's account table. |
| T23 | `public.USER_ACHIEVEMENTS` | 4 | 2 | 13 | Badges awarded to users, with one award per user/achievement pair. |
| T24 | `public.USER_INVENTORIES` | 5 | 2 | 13 | Purchased cosmetic items and their equipped state for each user. |
| T25 | `public.USER_MASTERY` | 10 | 2 | 10 | Current per-student/per-skill Bayesian Knowledge Tracing estimates and mastery flags. |
| T26 | `public.sinag_core_admininvitation` | 9 | 2 | 4 | Hashed, expiring invitations for school-administrator onboarding. |
| T27 | `public.sinag_core_classskillprerequisite` | 4 | 3 | 5 | Class-specific skill dependencies configured by its teacher. |
| T28 | `public.sinag_core_learningaccessoverride` | 10 | 4 | 8 | Expiring, revocable student access overrides for exactly one module or assignment. |
| T29 | `public.sinag_core_modulecompletion` | 5 | 2 | 10 | Once-per-student/module completion reward claims. |
| T30 | `public.sinag_core_passwordresetotp` | 7 | 1 | 4 | Hashed one-time password-reset challenges and their expiry/verification state. |
| T31 | `public.sinag_core_questassignment` | 9 | 3 | 8 | Independent class assignment, release state, target learner, mode and deadline configuration for a reusable quest. |
| T32 | `public.sinag_core_questattempt` | 16 | 5 | 9 | Student assessment/practice runs with frozen content, assignment context, timestamps and evidence policy. |
| T33 | `public.sinag_core_remediationplan` | 12 | 7 | 12 | An observed skill gap linked to its source run, approved practice and independent follow-up. |
| T34 | `public.sinag_core_remembereddevice` | 5 | 1 | 4 | Hashed credentials used to recognize and invalidate remembered-device sessions. |
| T35 | `public.sinag_core_rewardledger` | 9 | 1 | 10 | Attributed XP balance movements and earnings with an idempotent source identity. |
| T36 | `public.USERS_groups` | 3 | 2 | 15 | Django generated permission/group membership join. |
| T37 | `public.USERS_user_permissions` | 3 | 2 | 15 | Django generated permission/group membership join. |
| T38 | `public.auth_group` | 2 | 0 | 15 | Django permission groups. |
| T39 | `public.auth_group_permissions` | 3 | 2 | 15 | Django generated permission/group membership join. |
| T40 | `public.auth_permission` | 4 | 1 | 15 | Django permissions attached to model/content types. |
| T41 | `public.django_admin_log` | 8 | 2 | 16 | Django administration audit entries for changes to registered objects. |
| T42 | `public.django_content_type` | 3 | 0 | 15 | Django registry of installed model/content types. |
| T43 | `public.django_migrations` | 4 | 0 | 16 | Django migration application history. |
| T44 | `public.django_session` | 3 | 0 | 16 | Django framework session storage; distinct from SINAG login-event SESSIONS. |
| T45 | `auth.audit_log_entries` | 5 | 0 | 18 | Authentication audit event metadata. |
| T46 | `auth.custom_oauth_providers` | 25 | 0 | 23 | Configured OAuth identity-provider definitions. |
| T47 | `auth.flow_state` | 17 | 0 | 20 | Pending authentication and redirect flow state. |
| T48 | `auth.identities` | 9 | 1 | 17 | Identity-provider links for Supabase users. |
| T49 | `auth.instances` | 5 | 0 | 18 | Supabase Auth instance configuration metadata. |
| T50 | `auth.mfa_amr_claims` | 5 | 1 | 21 | Authentication-method reference claims for sessions. |
| T51 | `auth.mfa_challenges` | 7 | 1 | 21 | Multifactor verification challenges. |
| T52 | `auth.mfa_factors` | 13 | 1 | 21 | Registered multifactor authentication factors. |
| T53 | `auth.mfa_recovery_code_sets` | 7 | 2 | 21 | Recovery-code sets associated with multifactor factors. |
| T54 | `auth.mfa_recovery_codes` | 5 | 1 | 22 | Hashed multifactor recovery codes. |
| T55 | `auth.oauth_authorizations` | 17 | 2 | 23 | OAuth authorization request and decision state. |
| T56 | `auth.oauth_client_states` | 4 | 0 | 24 | Temporary OAuth client state. |
| T57 | `auth.oauth_clients` | 13 | 0 | 24 | Registered OAuth clients. |
| T58 | `auth.oauth_consents` | 6 | 2 | 24 | User consent grants for OAuth clients. |
| T59 | `auth.one_time_tokens` | 8 | 1 | 20 | One-time authentication token metadata. |
| T60 | `auth.refresh_tokens` | 9 | 1 | 19 | Refresh-token session metadata. |
| T61 | `auth.saml_providers` | 9 | 1 | 25 | SAML provider configuration. |
| T62 | `auth.saml_relay_states` | 8 | 2 | 25 | SAML relay/redirect flow state. |
| T63 | `auth.schema_migrations` | 1 | 0 | 18 | Supabase Auth migration history. |
| T64 | `auth.scim_tokens` | 8 | 1 | 25 | SCIM provisioning token metadata. |
| T65 | `auth.scim_users` | 10 | 2 | 25 | SCIM-provisioned identity mappings. |
| T66 | `auth.sessions` | 15 | 2 | 19 | Supabase authentication sessions. |
| T67 | `auth.sso_domains` | 5 | 1 | 26 | Domains associated with SSO providers. |
| T68 | `auth.sso_providers` | 5 | 0 | 26 | Single sign-on provider records. |
| T69 | `auth.users` | 35 | 0 | 17 | Supabase platform accounts; separate from public.USERS. |
| T70 | `auth.webauthn_challenges` | 6 | 1 | 22 | WebAuthn/passkey verification challenges. |
| T71 | `auth.webauthn_credentials` | 14 | 1 | 22 | Registered WebAuthn/passkey credentials. |
| T72 | `storage.buckets` | 14 | 0 | 27 | Storage bucket configuration. |
| T73 | `storage.buckets_analytics` | 7 | 0 | 27 | Analytics bucket metadata. |
| T74 | `storage.buckets_vectors` | 4 | 0 | 28 | Vector bucket metadata. |
| T75 | `storage.migrations` | 4 | 0 | 29 | Supabase Storage migration history. |
| T76 | `storage.objects` | 15 | 1 | 28 | Stored-object metadata. |
| T77 | `storage.s3_multipart_uploads` | 10 | 1 | 29 | Multipart upload state. |
| T78 | `storage.s3_multipart_uploads_parts` | 10 | 2 | 29 | Multipart upload part metadata. |
| T79 | `storage.vector_indexes` | 9 | 1 | 28 | Vector index definitions. |
| T80 | `realtime.messages` | 10 | 0 | 30 | Realtime message metadata and payload schema. |
| T81 | `realtime.schema_migrations` | 2 | 0 | 30 | Supabase Realtime migration history. |
| T82 | `realtime.subscription` | 9 | 0 | 30 | Realtime subscription configuration. |
| T83 | `vault.secrets` | 8 | 0 | 30 | Encrypted-secret storage schema; no stored values included. |
