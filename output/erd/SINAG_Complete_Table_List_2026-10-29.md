# SINAG complete database table list

Verified read-only against the configured Supabase database on 29 October 2026.
**83 non-system physical tables, 717 columns and 115 declared foreign keys.**
All table/column names are physical database names. Counts exclude views and PostgreSQL system catalogs.
The data dictionary includes every column. The complete ERD master and owning feature pages also show every column.
No account, student, token or secret values are included.

## SINAG application tables - 35

| No. | Exact table name | Columns | Foreign keys | Purpose |
| --- | --- | ---: | ---: | --- |
| 1 | `public.ACHIEVEMENTS` | 5 | 0 | Configured badges, visual assets and bonus settings; confirmed reward attribution is recorded in the ledger. |
| 2 | `public.CLASSES` | 8 | 1 | Teacher-owned classes, grade levels, enrollment invitation codes and term release controls. |
| 3 | `public.CURRICULUM_DOCUMENTS` | 7 | 0 | Grade/domain-tagged text chunks used as retrieval source material. |
| 4 | `public.DOCUMENT_EMBEDDINGS` | 5 | 1 | One stored embedding vector and model version for each curriculum text chunk. |
| 5 | `public.ENROLLMENTS` | 4 | 2 | Student membership in a class; one membership for each class/student pair. |
| 6 | `public.HINTS` | 10 | 3 | Step hints, their costs and optional requesting student, attempt and event attribution. |
| 7 | `public.INTERACTIONS` | 21 | 3 | Recorded student answers, accepted event receipts, rewards and saved mastery/evidence observations. |
| 8 | `public.LESSON_ITEMS` | 14 | 3 | Module content such as notes, AI lessons, activities, resources and polls, including review/publication state. |
| 9 | `public.LESSON_ITEM_PROGRESS` | 5 | 2 | Confirmed student completion of module items and recorded poll choices. |
| 10 | `public.LESSON_MODULES` | 10 | 3 | Ordered, teacher-owned learning modules inside a class and skill. |
| 11 | `public.LESSON_REVIEW_QUEUE` | 8 | 3 | Teacher review workflow for generated templates, including decision and escalation state. |
| 12 | `public.LESSON_TEMPLATES` | 13 | 6 | AI-generated lesson/quiz payloads, teacher approval and optional remediation/publication context. |
| 13 | `public.PROBLEMS` | 7 | 1 | Quest problems and their optional diagrams and accessible alternatives. |
| 14 | `public.QUEST_LINES` | 8 | 3 | Reusable quest/question collections; explicit class assignments are stored separately. |
| 15 | `public.QUEST_PROGRESS` | 6 | 3 | Student participation/submission state for a quest within a class. |
| 16 | `public.SCAFFOLDED_STEPS` | 10 | 2 | Ordered graded question steps, answer validation patterns, choices and answer-review text. |
| 17 | `public.SCHOOLS` | 5 | 0 | School identity and location used to scope users and learning records. |
| 18 | `public.SESSIONS` | 6 | 2 | Recorded SINAG login sessions with school provenance for activity analytics. |
| 19 | `public.SHOP_ITEMS` | 5 | 0 | Available cosmetic shop products, frontend asset identifiers and XP prices. |
| 20 | `public.SKILLS` | 7 | 1 | Mathematics skills and their grade, term, curriculum code, domain and optional parent skill. |
| 21 | `public.TELEMETRY_LOGS` | 13 | 1 | Recorded AI endpoint execution, usage, success and optional cost/school provenance. |
| 22 | `public.USERS` | 29 | 2 | Django user accounts, school/role membership, account state and gamification profile. This is SINAG's account table. |
| 23 | `public.USER_ACHIEVEMENTS` | 4 | 2 | Badges awarded to users, with one award per user/achievement pair. |
| 24 | `public.USER_INVENTORIES` | 5 | 2 | Purchased cosmetic items and their equipped state for each user. |
| 25 | `public.USER_MASTERY` | 10 | 2 | Current per-student/per-skill Bayesian Knowledge Tracing estimates and mastery flags. |
| 26 | `public.sinag_core_admininvitation` | 9 | 2 | Hashed, expiring invitations for school-administrator onboarding. |
| 27 | `public.sinag_core_classskillprerequisite` | 4 | 3 | Class-specific skill dependencies configured by its teacher. |
| 28 | `public.sinag_core_learningaccessoverride` | 10 | 4 | Expiring, revocable student access overrides for exactly one module or assignment. |
| 29 | `public.sinag_core_modulecompletion` | 5 | 2 | Once-per-student/module completion reward claims. |
| 30 | `public.sinag_core_passwordresetotp` | 7 | 1 | Hashed one-time password-reset challenges and their expiry/verification state. |
| 31 | `public.sinag_core_questassignment` | 9 | 3 | Independent class assignment, release state, target learner, mode and deadline configuration for a reusable quest. |
| 32 | `public.sinag_core_questattempt` | 16 | 5 | Student assessment/practice runs with frozen content, assignment context, timestamps and evidence policy. |
| 33 | `public.sinag_core_remediationplan` | 12 | 7 | An observed skill gap linked to its source run, approved practice and independent follow-up. |
| 34 | `public.sinag_core_remembereddevice` | 5 | 1 | Hashed credentials used to recognize and invalidate remembered-device sessions. |
| 35 | `public.sinag_core_rewardledger` | 9 | 1 | Attributed XP balance movements and earnings with an idempotent source identity. |

## Django join and support tables - 9

| No. | Exact table name | Columns | Foreign keys | Purpose |
| --- | --- | ---: | ---: | --- |
| 36 | `public.USERS_groups` | 3 | 2 | Django generated permission/group membership join. |
| 37 | `public.USERS_user_permissions` | 3 | 2 | Django generated permission/group membership join. |
| 38 | `public.auth_group` | 2 | 0 | Django permission groups. |
| 39 | `public.auth_group_permissions` | 3 | 2 | Django generated permission/group membership join. |
| 40 | `public.auth_permission` | 4 | 1 | Django permissions attached to model/content types. |
| 41 | `public.django_admin_log` | 8 | 2 | Django administration audit entries for changes to registered objects. |
| 42 | `public.django_content_type` | 3 | 0 | Django registry of installed model/content types. |
| 43 | `public.django_migrations` | 4 | 0 | Django migration application history. |
| 44 | `public.django_session` | 3 | 0 | Django framework session storage; distinct from SINAG login-event SESSIONS. |

## Supabase auth tables - 27

| No. | Exact table name | Columns | Foreign keys | Purpose |
| --- | --- | ---: | ---: | --- |
| 45 | `auth.audit_log_entries` | 5 | 0 | Authentication audit event metadata. |
| 46 | `auth.custom_oauth_providers` | 25 | 0 | Configured OAuth identity-provider definitions. |
| 47 | `auth.flow_state` | 17 | 0 | Pending authentication and redirect flow state. |
| 48 | `auth.identities` | 9 | 1 | Identity-provider links for Supabase users. |
| 49 | `auth.instances` | 5 | 0 | Supabase Auth instance configuration metadata. |
| 50 | `auth.mfa_amr_claims` | 5 | 1 | Authentication-method reference claims for sessions. |
| 51 | `auth.mfa_challenges` | 7 | 1 | Multifactor verification challenges. |
| 52 | `auth.mfa_factors` | 13 | 1 | Registered multifactor authentication factors. |
| 53 | `auth.mfa_recovery_code_sets` | 7 | 2 | Recovery-code sets associated with multifactor factors. |
| 54 | `auth.mfa_recovery_codes` | 5 | 1 | Hashed multifactor recovery codes. |
| 55 | `auth.oauth_authorizations` | 17 | 2 | OAuth authorization request and decision state. |
| 56 | `auth.oauth_client_states` | 4 | 0 | Temporary OAuth client state. |
| 57 | `auth.oauth_clients` | 13 | 0 | Registered OAuth clients. |
| 58 | `auth.oauth_consents` | 6 | 2 | User consent grants for OAuth clients. |
| 59 | `auth.one_time_tokens` | 8 | 1 | One-time authentication token metadata. |
| 60 | `auth.refresh_tokens` | 9 | 1 | Refresh-token session metadata. |
| 61 | `auth.saml_providers` | 9 | 1 | SAML provider configuration. |
| 62 | `auth.saml_relay_states` | 8 | 2 | SAML relay/redirect flow state. |
| 63 | `auth.schema_migrations` | 1 | 0 | Supabase Auth migration history. |
| 64 | `auth.scim_tokens` | 8 | 1 | SCIM provisioning token metadata. |
| 65 | `auth.scim_users` | 10 | 2 | SCIM-provisioned identity mappings. |
| 66 | `auth.sessions` | 15 | 2 | Supabase authentication sessions. |
| 67 | `auth.sso_domains` | 5 | 1 | Domains associated with SSO providers. |
| 68 | `auth.sso_providers` | 5 | 0 | Single sign-on provider records. |
| 69 | `auth.users` | 35 | 0 | Supabase platform accounts; separate from public.USERS. |
| 70 | `auth.webauthn_challenges` | 6 | 1 | WebAuthn/passkey verification challenges. |
| 71 | `auth.webauthn_credentials` | 14 | 1 | Registered WebAuthn/passkey credentials. |

## Supabase storage tables - 8

| No. | Exact table name | Columns | Foreign keys | Purpose |
| --- | --- | ---: | ---: | --- |
| 72 | `storage.buckets` | 14 | 0 | Storage bucket configuration. |
| 73 | `storage.buckets_analytics` | 7 | 0 | Analytics bucket metadata. |
| 74 | `storage.buckets_vectors` | 4 | 0 | Vector bucket metadata. |
| 75 | `storage.migrations` | 4 | 0 | Supabase Storage migration history. |
| 76 | `storage.objects` | 15 | 1 | Stored-object metadata. |
| 77 | `storage.s3_multipart_uploads` | 10 | 1 | Multipart upload state. |
| 78 | `storage.s3_multipart_uploads_parts` | 10 | 2 | Multipart upload part metadata. |
| 79 | `storage.vector_indexes` | 9 | 1 | Vector index definitions. |

## Supabase realtime tables - 3

| No. | Exact table name | Columns | Foreign keys | Purpose |
| --- | --- | ---: | ---: | --- |
| 80 | `realtime.messages` | 10 | 0 | Realtime message metadata and payload schema. |
| 81 | `realtime.schema_migrations` | 2 | 0 | Supabase Realtime migration history. |
| 82 | `realtime.subscription` | 9 | 0 | Realtime subscription configuration. |

## Supabase vault tables - 1

| No. | Exact table name | Columns | Foreign keys | Purpose |
| --- | --- | ---: | ---: | --- |
| 83 | `vault.secrets` | 8 | 0 | Encrypted-secret storage schema; no stored values included. |

## Views excluded from physical table counts

- `vault.decrypted_secrets` (view; not a physical table).
