# SINAG Database Data Dictionary

Verified 28 October 2026 using read-only PostgreSQL metadata. 44 public tables / 344 columns; 39 platform tables / 373 columns; 83 physical tables / 717 columns total.

Use the public application tables for the main SINAG ERD. Supabase auth.users is distinct from SINAG public.USERS. PK = primary key; FK = declared foreign key; UK = unique key. UUID is native 16 bytes, not VARCHAR(36).

VARCHAR/CHAR sizes are character limits; fixed sizes are bytes; NUMERIC sizes are precision,scale. Variable has no fixed declared length. NULL and blank strings are distinct.

Physical BIGINT is used for auth_group_permissions.id despite the runtime implicit INTEGER inference. All public column names and nullability match; no schema changes were made.

## SINAG application tables

### public.SCHOOLS

School identity and location used to scope users and learning records.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| School_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| School_Name | VARCHAR | 150 chars | NOT NULL | School name. |
| School_Code (UK) | VARCHAR | 10 chars | NOT NULL | Unique school code. Unique. |
| School_Region | VARCHAR | 100 chars | NOT NULL | School region/location label. |
| School_CreatedAt | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |

### public.USERS

Django user accounts, school/role membership, account state and gamification profile. This is SINAG's account table.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| password | VARCHAR | 128 chars | NOT NULL | Django password hash; never the plaintext password. |
| last_login | TIMESTAMPTZ | 8 bytes | NULL | Most recent recorded account login time. |
| is_superuser | BOOLEAN | 1 byte | NOT NULL | Whether the account has Django superuser authority. |
| username (UK) | VARCHAR | 150 chars | NOT NULL | Unique login identifier. Unique. |
| first_name | VARCHAR | 150 chars | NOT NULL | User first name. |
| last_name | VARCHAR | 150 chars | NOT NULL | User last name. |
| email | VARCHAR | 254 chars | NOT NULL | Email address. |
| is_staff | BOOLEAN | 1 byte | NOT NULL | Whether Django admin-site access is permitted. |
| is_active | BOOLEAN | 1 byte | NOT NULL | Whether this account or assignment is enabled. |
| date_joined | TIMESTAMPTZ | 8 bytes | NOT NULL | Account creation timestamp. |
| User_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| User_Role | VARCHAR | 20 chars | NOT NULL | Application role: student, teacher or school admin. Superuser authority is stored separately. |
| User_StudentId | VARCHAR | 50 chars | NULL | Student identifier used by the application. |
| User_IsFirstLogin | BOOLEAN | 1 byte | NOT NULL | Whether first-login password setup is required. |
| User_CurrentXp | INTEGER | 4 bytes | NOT NULL | Current spendable XP balance. |
| User_Streak | INTEGER | 4 bytes | NOT NULL | Recorded consecutive-login day count. |
| User_LastLoginDate | DATE | 4 bytes | NULL | Last date used by the login-streak calculation. |
| User_AssignedGrades | JSONB | Variable | NOT NULL | Assigned grade levels stored as a JSON list. |
| User_CreatedBy (FK) | UUID | 16 bytes | NULL | Account that provisioned this user. References public.USERS.User_ID. |
| User_SchoId (FK) | UUID | 16 bytes | NULL | Reference to the associated school. References public.SCHOOLS.School_ID. |
| User_Status | VARCHAR | 20 chars | NOT NULL | Application onboarding/lifecycle status. |
| User_TeacherId (UK) | VARCHAR | 6 chars | NULL | Teacher identifier used by the application. Unique when non-NULL. |
| User_AvatarId | SMALLINT | 2 bytes | NOT NULL | Selected frontend avatar identifier. |
| User_UnlimitedXp | BOOLEAN | 1 byte | NOT NULL | Whether the account uses the unlimited-XP option. |
| User_Level | INTEGER | 4 bytes | NOT NULL | Gamification level. |
| User_ProfileBio | VARCHAR | 160 chars | NOT NULL | User profile biography. |
| User_ProfileBanner | VARCHAR | 20 chars | NOT NULL | Selected frontend profile-banner key. |
| lifetime_xp | INTEGER | 4 bytes | NOT NULL | Recorded cumulative earned XP. |
| lifetime_xp_is_estimate | BOOLEAN | 1 byte | NOT NULL | Whether historical lifetime XP is an estimate. |

Database check: CHECK (("User_AvatarId" >= 0)).

Database check: CHECK (("User_Level" >= 0)).

Database check: CHECK ((lifetime_xp >= 0)).

Application choices: User_Role = student, teacher, admin; User_Status = pending, active, inactive, archived.

### public.SESSIONS

Recorded SINAG login sessions with school provenance for activity analytics.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Session_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Session_LoginTime | TIMESTAMPTZ | 8 bytes | NOT NULL | Time the login session started. |
| Session_LogoutTime | TIMESTAMPTZ | 8 bytes | NULL | Time the login session ended, when recorded. |
| Session_DeviceType | VARCHAR | 50 chars | NULL | Recorded device category. |
| Session_UserId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated user. References public.USERS.User_ID. |
| school_id (FK) | UUID | 16 bytes | NULL | Reference to the associated school. References public.SCHOOLS.School_ID. |

### public.sinag_core_remembereddevice

Hashed credentials used to recognize and invalidate remembered-device sessions.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| token_hash (UK) | VARCHAR | 64 chars | NOT NULL | One-way token hash used for verification; not the raw token. Unique. |
| password_hash | VARCHAR | 128 chars | NOT NULL | Password-state hash used to invalidate remembered-device sessions after a password change. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated user. References public.USERS.User_ID. |

### public.sinag_core_passwordresetotp

Hashed one-time password-reset challenges and their expiry/verification state.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| otp_code | VARCHAR | 128 chars | NOT NULL | One-way hash of the password-reset code. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| expires_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Expiry/deadline timestamp. |
| is_used | BOOLEAN | 1 byte | NOT NULL | Whether the one-time challenge has been consumed. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated user. References public.USERS.User_ID. |
| failed_attempts | SMALLINT | 2 bytes | NOT NULL | Failed code-verification attempt count. |

Database check: CHECK ((failed_attempts >= 0)).

### public.CLASSES

Teacher-owned classes, grade levels, enrollment invitation codes and term release controls.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Class_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Class_Name | VARCHAR | 100 chars | NOT NULL | Class/section name. |
| Class_InviteCode (UK) | VARCHAR | 10 chars | NOT NULL | Unique code used to join the class. Unique. |
| Class_GradeLevel | INTEGER | 4 bytes | NOT NULL | Curriculum or class grade level. |
| Class_Term1_Locked | BOOLEAN | 1 byte | NOT NULL | Whether the class first term is locked. |
| Class_Term2_Locked | BOOLEAN | 1 byte | NOT NULL | Whether the class second term is locked. |
| Class_Term3_Locked | BOOLEAN | 1 byte | NOT NULL | Whether the class third term is locked. |
| Class_UserId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated teacher. References public.USERS.User_ID. |

### public.ENROLLMENTS

Student membership in a class; one membership for each class/student pair.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Enrollment_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Enrollment_CreatedAt | TIMESTAMPTZ | 8 bytes | NOT NULL | Time the class enrollment was recorded. |
| Enrollment_ClasId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated enrolled class. References public.CLASSES.Class_ID. |
| Enrollment_UserId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated student. References public.USERS.User_ID. |

Composite unique: Enrollment_ClasId, Enrollment_UserId.

### public.SKILLS

Mathematics skills and their grade, term, curriculum code, domain and optional parent skill.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Skill_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Skill_Name | VARCHAR | 100 chars | NOT NULL | Mathematics skill/topic name. |
| Skill_DepedCode | VARCHAR | 50 chars | NULL | Supplied curriculum competency code; may be absent. |
| Skill_TermNumber | INTEGER | 4 bytes | NOT NULL | Configured school term number. |
| Skill_GradeLevel | INTEGER | 4 bytes | NOT NULL | Curriculum or class grade level. |
| Skill_SkilId (FK) | UUID | 16 bytes | NULL | Optional parent skill in the skill hierarchy. References public.SKILLS.Skill_ID. |
| domain | VARCHAR | 80 chars | NOT NULL | Mathematics domain used for content organization and retrieval filtering. |

### public.LESSON_MODULES

Ordered, teacher-owned learning modules inside a class and skill.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Module_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Module_Title | VARCHAR | 200 chars | NOT NULL | Displayed title. |
| Module_Desc | TEXT | Variable | NOT NULL | Descriptive text. |
| Module_Order | INTEGER | 4 bytes | NOT NULL | Display/learning sequence position. |
| Module_IsPub | BOOLEAN | 1 byte | NOT NULL | Whether the module has been published. |
| Module_Created | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| Module_ClassId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated class ref. References public.CLASSES.Class_ID. |
| Module_SkillId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated skill. References public.SKILLS.Skill_ID. |
| Module_PrereqId (FK) | UUID | 16 bytes | NULL | Module that must satisfy prerequisite rules before this module unlocks. References public.LESSON_MODULES.Module_ID. |
| Module_UnlockAt | TIMESTAMPTZ | 8 bytes | NULL | Optional scheduled module release time. |

### public.LESSON_ITEMS

Module content such as notes, AI lessons, activities, resources and polls, including review/publication state.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Item_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Item_Type | VARCHAR | 20 chars | NOT NULL | Lesson-item category. |
| Item_Title | VARCHAR | 200 chars | NOT NULL | Displayed title. |
| Item_Content | JSONB | Variable | NOT NULL | Lesson-item JSON payload, such as text, poll configuration or activity metadata. |
| Item_Order | INTEGER | 4 bytes | NOT NULL | Display/learning sequence position. |
| Item_Created | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| Item_QuestId (FK) | UUID | 16 bytes | NULL | Reference to the associated quest. References public.QUEST_LINES.Quest_ID. |
| Item_ModuleId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated module. References public.LESSON_MODULES.Module_ID. |
| Item_AIGen | BOOLEAN | 1 byte | NOT NULL | Whether AI generated this lesson item. |
| Item_Url | VARCHAR | 200 chars | NOT NULL | External resource address. |
| Item_ReviewDate | TIMESTAMPTZ | 8 bytes | NULL | Time the content review was recorded. |
| Item_ReviewerId (FK) | UUID | 16 bytes | NULL | User who recorded the review decision. References public.USERS.User_ID. |
| Item_Status | VARCHAR | 20 chars | NOT NULL | Workflow or completion status. |
| generation_metadata | JSONB | Variable | NOT NULL | Saved AI source, model, generation and validation provenance. |

Application choices: Item_Type = note, ai_lesson, activity, resource, poll; Item_Status = draft, pending_review, published, rejected.

### public.LESSON_ITEM_PROGRESS

Confirmed student completion of module items and recorded poll choices.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| ItemProg_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| ItemProg_CompletedAt | TIMESTAMPTZ | 8 bytes | NOT NULL | Completion/finalization timestamp. |
| ItemProg_PollChoice | VARCHAR | 200 chars | NULL | Stored poll response choice. |
| ItemProg_ItemId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated item. References public.LESSON_ITEMS.Item_ID. |
| ItemProg_UserId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated student. References public.USERS.User_ID. |

Composite unique: ItemProg_UserId, ItemProg_ItemId.

### public.QUEST_LINES

Reusable quest/question collections; explicit class assignments are stored separately.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Quest_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Quest_Name | VARCHAR | 100 chars | NOT NULL | Quest title. |
| Quest_DueDate | TIMESTAMPTZ | 8 bytes | NULL | Configured assignment or legacy quest deadline. |
| Quest_XpMultiplier | DOUBLE PRECISION | 8 bytes | NOT NULL | Configured quest XP multiplier. |
| Quest_ClassId (FK) | UUID | 16 bytes | NULL | Reference to the associated assigned class. References public.CLASSES.Class_ID. |
| Quest_SkilId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated skill. References public.SKILLS.Skill_ID. |
| is_shared | BOOLEAN | 1 byte | NOT NULL | Whether the quest is marked reusable/shared subject to access rules. |
| created_by_id (FK) | UUID | 16 bytes | NULL | User who created or issued this record. References public.USERS.User_ID. |

### public.QUEST_PROGRESS

Student participation/submission state for a quest within a class.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Prog_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Prog_Status | VARCHAR | 20 chars | NOT NULL | Workflow or completion status. |
| Prog_CompletedAt | TIMESTAMPTZ | 8 bytes | NULL | Completion/finalization timestamp. |
| Prog_Class (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated class ref. References public.CLASSES.Class_ID. |
| Prog_Quest (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated quest. References public.QUEST_LINES.Quest_ID. |
| Prog_Student (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated student. References public.USERS.User_ID. |

Composite unique: Prog_Student, Prog_Quest, Prog_Class.

Application choices: Prog_Status = pending, completed, overdue.

### public.sinag_core_questassignment

Independent class assignment, release state, target learner, mode and deadline configuration for a reusable quest.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| due_date | TIMESTAMPTZ | 8 bytes | NULL | Configured assignment or legacy quest deadline. |
| is_active | BOOLEAN | 1 byte | NOT NULL | Whether this account or assignment is enabled. |
| mode | VARCHAR | 20 chars | NOT NULL | Assessment or practice mode. |
| time_limit_seconds | INTEGER | 4 bytes | NOT NULL | Allowed quest duration in seconds. |
| assigned_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Time this class assignment was recorded. |
| class_ref_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated class ref. References public.CLASSES.Class_ID. |
| quest_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated quest. References public.QUEST_LINES.Quest_ID. |
| target_student_id (FK) | UUID | 16 bytes | NULL | Optional learner targeted by this assignment. References public.USERS.User_ID. |

Database check: CHECK ((time_limit_seconds >= 0)).

Composite unique: quest_id, class_ref_id.

Application choices: mode = assessment, practice.

### public.sinag_core_rewardledger

Attributed XP balance movements and earnings with an idempotent source identity.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| source_key | VARCHAR | 160 chars | NOT NULL | Unique reward-source identity within a user, used to prevent duplicate attribution. |
| kind | VARCHAR | 32 chars | NOT NULL | Reward-ledger entry category. |
| balance_delta | INTEGER | 4 bytes | NOT NULL | Signed change to the spendable XP balance. |
| earned_delta | INTEGER | 4 bytes | NOT NULL | Nonnegative XP earnings attributed to this ledger entry. |
| balance_after | INTEGER | 4 bytes | NOT NULL | Balance after the ledger entry. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| metadata | JSONB | Variable | NOT NULL | Structured JSON attribution and supporting metadata. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated user. References public.USERS.User_ID. |

Database check: CHECK ((earned_delta >= 0)).

Composite unique: user_id, source_key.

### public.sinag_core_classskillprerequisite

Class-specific skill dependencies configured by its teacher.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| class_ref_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated class ref. References public.CLASSES.Class_ID. |
| required_skill_id (FK) | UUID | 16 bytes | NOT NULL | Skill required before the dependent skill is available. References public.SKILLS.Skill_ID. |
| skill_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated skill. References public.SKILLS.Skill_ID. |

Database check: CHECK ((NOT (skill_id = required_skill_id))).

Composite unique: class_ref_id, skill_id, required_skill_id.

### public.sinag_core_learningaccessoverride

Expiring, revocable student access overrides for exactly one module or assignment.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| reason | VARCHAR | 500 chars | NOT NULL | Recorded override reason. |
| gates | JSONB | Variable | NOT NULL | JSON list of access gates covered by the override. |
| expires_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Expiry/deadline timestamp. |
| revoked_at | TIMESTAMPTZ | 8 bytes | NULL | Time authorization was revoked, if applicable. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| assignment_id (FK) | UUID | 16 bytes | NULL | Reference to the associated assignment. References public.sinag_core_questassignment.id. |
| granted_by_id (FK) | UUID | 16 bytes | NOT NULL | User who authorized the temporary access override. References public.USERS.User_ID. |
| module_id (FK) | UUID | 16 bytes | NULL | Reference to the associated module. References public.LESSON_MODULES.Module_ID. |
| student_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated student. References public.USERS.User_ID. |

Database check: CHECK ((((assignment_id IS NULL) AND (module_id IS NOT NULL)) OR ((assignment_id IS NOT NULL) AND (module_id IS NULL)))).

### public.sinag_core_questattempt

Student assessment/practice runs with frozen content, assignment context, timestamps and evidence policy.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| step_ids | JSONB | Variable | NOT NULL | Frozen list of required step identifiers for this run. |
| started_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Run start time. |
| completed_at | TIMESTAMPTZ | 8 bytes | NULL | Completion/finalization timestamp. |
| class_ref_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated class ref. References public.CLASSES.Class_ID. |
| item_id (FK) | UUID | 16 bytes | NULL | Reference to the associated item. References public.LESSON_ITEMS.Item_ID. |
| quest_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated quest. References public.QUEST_LINES.Quest_ID. |
| student_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated student. References public.USERS.User_ID. |
| expires_at | TIMESTAMPTZ | 8 bytes | NULL | Expiry/deadline timestamp. |
| content_snapshot | JSONB | Variable | NOT NULL | Frozen grading and presentation context for the run. |
| content_version | VARCHAR | 64 chars | NOT NULL | Hash/version of the content captured for this run. |
| evidence_policy_version | VARCHAR | 40 chars | NOT NULL | Version of the policy governing independent mastery evidence. |
| mode | VARCHAR | 20 chars | NOT NULL | Assessment or practice mode. |
| state | VARCHAR | 24 chars | NOT NULL | Run lifecycle state. |
| submitted_at | TIMESTAMPTZ | 8 bytes | NULL | Time the run was submitted. |
| assignment_id (FK) | UUID | 16 bytes | NULL | Reference to the associated assignment. References public.sinag_core_questassignment.id. |

Application choices: state = in_progress, submitted, awaiting_validation, finalized, cancelled.

### public.sinag_core_modulecompletion

Once-per-student/module completion reward claims.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| xp_awarded | INTEGER | 4 bytes | NOT NULL | Confirmed XP credited for the interaction or completion claim. |
| completed_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Completion/finalization timestamp. |
| module_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated module. References public.LESSON_MODULES.Module_ID. |
| student_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated student. References public.USERS.User_ID. |

Database check: CHECK ((xp_awarded >= 0)).

Composite unique: student_id, module_id.

### public.PROBLEMS

Quest problems and their optional diagrams and accessible alternatives.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Problem_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Problem_Text | TEXT | Variable | NOT NULL | Problem statement. |
| Problem_IsGenerated | BOOLEAN | 1 byte | NOT NULL | Whether AI generated the problem. |
| Problem_QuesId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated quest. References public.QUEST_LINES.Quest_ID. |
| Problem_DiagramAlt | VARCHAR | 255 chars | NOT NULL | Accessible text alternative for the diagram. |
| Problem_DiagramData | TEXT | Variable | NULL | Raw diagram SVG or referenced image address. |
| Problem_DiagramType | VARCHAR | 20 chars | NOT NULL | Diagram representation: none, SVG or image URL. |

Application choices: Problem_DiagramType = none, svg, image_url.

### public.SCAFFOLDED_STEPS

Ordered graded question steps, answer validation patterns, choices and answer-review text.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Step_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Step_Order | INTEGER | 4 bytes | NOT NULL | Instructional question-step order. |
| Step_Expected | VARCHAR | 255 chars | NOT NULL | Bounded grading answer-validation pattern. |
| Step_XpReward | INTEGER | 4 bytes | NOT NULL | Configured XP reward for a correctly graded step. |
| Step_ProblemId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated problem. References public.PROBLEMS.Problem_ID. |
| Step_SkilId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated skill. References public.SKILLS.Skill_ID. |
| Step_ExpectedDisplay | VARCHAR | 255 chars | NOT NULL | Human-readable answer or worked-review text. |
| Step_Instruction | TEXT | Variable | NOT NULL | Prompt displayed for this step. |
| Step_Options | JSONB | Variable | NULL | JSON choices for a multiple-choice step. |
| Step_Type | VARCHAR | 25 chars | NOT NULL | Answer interaction type. |

Application choices: Step_Type = text_input, multiple_choice, equation_input.

### public.HINTS

Step hints, their costs and optional requesting student, attempt and event attribution.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Hint_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Hint_Text | TEXT | Variable | NOT NULL | Hint content. |
| Hint_Order | INTEGER | 4 bytes | NOT NULL | Hint sequence position. |
| Hint_XpCost | INTEGER | 4 bytes | NOT NULL | Configured XP cost. |
| Hint_ScafId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated step. References public.SCAFFOLDED_STEPS.Step_ID. |
| attempt_id (FK) | UUID | 16 bytes | NULL | Reference to the associated attempt. References public.sinag_core_questattempt.id. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Record creation timestamp. |
| event_id (UK) | UUID | 16 bytes | NULL | Stable event UUID for idempotent submission or hint attribution. Unique when non-NULL. |
| student_id (FK) | UUID | 16 bytes | NULL | Reference to the associated student. References public.USERS.User_ID. |
| generation_metadata | JSONB | Variable | NOT NULL | Saved AI source, model, generation and validation provenance. |

### public.USER_MASTERY

Current per-student/per-skill Bayesian Knowledge Tracing estimates and mastery flags.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Mastery_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Mastery_PL | DOUBLE PRECISION | 8 bytes | NOT NULL | Current probability that the learner knows the skill. |
| Mastery_PT | DOUBLE PRECISION | 8 bytes | NOT NULL | BKT probability of learning after an opportunity. |
| Mastery_PS | DOUBLE PRECISION | 8 bytes | NOT NULL | BKT probability of a slip despite knowing the skill. |
| Mastery_PG | DOUBLE PRECISION | 8 bytes | NOT NULL | BKT probability of guessing correctly without knowing the skill. |
| Mastery_IsMastered | BOOLEAN | 1 byte | NOT NULL | Recorded mastery flag under the configured policy. |
| Mastery_LastUpdated | TIMESTAMPTZ | 8 bytes | NOT NULL | Most recent mastery-record update time. |
| Mastery_SkilId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated skill. References public.SKILLS.Skill_ID. |
| Mastery_UserId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated user. References public.USERS.User_ID. |
| Mastery_ConsecutiveFailures | INTEGER | 4 bytes | NOT NULL | Recorded consecutive incorrect-response count. |

Composite unique: Mastery_UserId, Mastery_SkilId.

### public.INTERACTIONS

Recorded student answers, accepted event receipts, rewards and saved mastery/evidence observations.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Interaction_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Interaction_IsCorrect | BOOLEAN | 1 byte | NOT NULL | Server-recorded grading result. |
| Interaction_UsedHint | BOOLEAN | 1 byte | NOT NULL | Whether assistance was recorded for the response. |
| Interaction_Timestamp | TIMESTAMPTZ | 8 bytes | NOT NULL | Server-recorded event/request timestamp. |
| Interaction_LastSynced | TIMESTAMPTZ | 8 bytes | NULL | Last recorded synchronization time. |
| Interaction_UserId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated user. References public.USERS.User_ID. |
| Interaction_StepId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated step. References public.SCAFFOLDED_STEPS.Step_ID. |
| attempt_id (FK) | UUID | 16 bytes | NULL | Reference to the associated attempt. References public.sinag_core_questattempt.id. |
| xp_awarded | INTEGER | 4 bytes | NULL | Confirmed XP credited for the interaction or completion claim. |
| event_id (UK) | UUID | 16 bytes | NULL | Stable event UUID for idempotent submission or hint attribution. Unique when non-NULL. |
| evidence_policy_version | VARCHAR | 40 chars | NOT NULL | Version of the policy governing independent mastery evidence. |
| mastery_after | DOUBLE PRECISION | 8 bytes | NULL | Saved mastery probability after this response. |
| mastery_before | DOUBLE PRECISION | 8 bytes | NULL | Saved mastery probability before this response. |
| mastery_parameters | JSONB | Variable | NOT NULL | BKT parameter snapshot saved with the response. |
| occurred_at | TIMESTAMPTZ | 8 bytes | NULL | Client-reported event occurrence time; distinct from server acceptance time. |
| payload_hash | VARCHAR | 64 chars | NOT NULL | Hash of the event payload used to detect conflicting event reuse. |
| response_payload | JSONB | Variable | NOT NULL | Saved server grading/event receipt. |
| submission_index | INTEGER | 4 bytes | NULL | Saved per-step response order within the run. |
| evidence_exclusion_reason | VARCHAR | 40 chars | NOT NULL | Reason the response is excluded from independent mastery evidence. |
| mastery_eligible | BOOLEAN | 1 byte | NULL | Whether the response supplies mastery evidence; NULL means eligibility was not recorded. |
| normalized_answer | VARCHAR | 128 chars | NOT NULL | Normalized learner answer retained for grading/event reconciliation. |

Database check: CHECK ((submission_index >= 0)).

Database check: CHECK ((xp_awarded >= 0)).

### public.LESSON_TEMPLATES

AI-generated lesson/quiz payloads, teacher approval and optional remediation/publication context.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Template_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Template_Payload | JSONB | Variable | NOT NULL | Structured generated lesson/question payload. |
| Template_Tier | VARCHAR | 20 chars | NOT NULL | AI review-priority classification; not a substitute for current approval/release rules. |
| Template_ApprovedAt | TIMESTAMPTZ | 8 bytes | NULL | Time approval was recorded. |
| Template_CreatedAt | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| Template_ApprovedBy (FK) | UUID | 16 bytes | NULL | Teacher/user who approved this template. References public.USERS.User_ID. |
| Template_SkilId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated skill. References public.SKILLS.Skill_ID. |
| created_by_id (FK) | UUID | 16 bytes | NULL | User who created or issued this record. References public.USERS.User_ID. |
| published_quest_id (FK, UK) | UUID | 16 bytes | NULL | Quest created from the approved template. References public.QUEST_LINES.Quest_ID. Unique when non-NULL. |
| target_class_id (FK) | UUID | 16 bytes | NULL | Class targeted by this draft/template. References public.CLASSES.Class_ID. |
| generation_metadata | JSONB | Variable | NOT NULL | Saved AI source, model, generation and validation provenance. |
| purpose | VARCHAR | 20 chars | NOT NULL | Practice or independent follow-up purpose. |
| remediation_id (FK) | UUID | 16 bytes | NULL | Reference to the associated remediation. References public.sinag_core_remediationplan.id. |

Application choices: Template_Tier = high_confidence, medium_confidence, low_confidence; purpose = practice, followup.

### public.sinag_core_remediationplan

An observed skill gap linked to its source run, approved practice and independent follow-up.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| explanation | TEXT | Variable | NOT NULL | Recorded explanation of the observed skill gap. |
| generation_metadata | JSONB | Variable | NOT NULL | Saved AI source, model, generation and validation provenance. |
| released_at | TIMESTAMPTZ | 8 bytes | NULL | Time the remediation was released. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| followup_assignment_id (FK, UK) | UUID | 16 bytes | NULL | Released independent follow-up assignment. References public.sinag_core_questassignment.id. Unique when non-NULL. |
| followup_attempt_id (FK, UK) | UUID | 16 bytes | NULL | Independent follow-up run fixed to this remediation record. References public.sinag_core_questattempt.id. Unique when non-NULL. |
| practice_assignment_id (FK, UK) | UUID | 16 bytes | NULL | Released targeted practice assignment. References public.sinag_core_questassignment.id. Unique when non-NULL. |
| practice_attempt_id (FK, UK) | UUID | 16 bytes | NULL | Practice run fixed to this remediation record. References public.sinag_core_questattempt.id. Unique when non-NULL. |
| released_by_id (FK) | UUID | 16 bytes | NULL | User who released the remediation assignments. References public.USERS.User_ID. |
| skill_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated skill. References public.SKILLS.Skill_ID. |
| source_attempt_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated source attempt. References public.sinag_core_questattempt.id. |

Composite unique: source_attempt_id, skill_id.

### public.LESSON_REVIEW_QUEUE

Teacher review workflow for generated templates, including decision and escalation state.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Queue_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Queue_Tier | VARCHAR | 20 chars | NOT NULL | AI review-priority classification; not a substitute for current approval/release rules. |
| Queue_Status | VARCHAR | 20 chars | NOT NULL | Workflow or completion status. |
| Queue_CreatedAt | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| Queue_EscalatesAt | TIMESTAMPTZ | 8 bytes | NULL | Optional deadline for review escalation. |
| Queue_ReviewedBy (FK) | UUID | 16 bytes | NULL | User who recorded the review decision. References public.USERS.User_ID. |
| Queue_TempId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated template. References public.LESSON_TEMPLATES.Template_ID. |
| Queue_SkilId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated skill. References public.SKILLS.Skill_ID. |

Application choices: Queue_Tier = high_confidence, medium_confidence, low_confidence; Queue_Status = pending, approved, rejected, needs_edit.

### public.ACHIEVEMENTS

Configured badges, visual assets and bonus settings; confirmed reward attribution is recorded in the ledger.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Achievement_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Achievement_BadgeName | VARCHAR | 100 chars | NOT NULL | Achievement/badge name. |
| Achievement_Desc | TEXT | Variable | NOT NULL | Descriptive text. |
| Achievement_Icon | VARCHAR | 255 chars | NOT NULL | Badge image or asset reference. |
| Achievement_XpBonus | INTEGER | 4 bytes | NOT NULL | Configured badge bonus; confirmed earnings require ledger attribution. |

### public.USER_ACHIEVEMENTS

Badges awarded to users, with one award per user/achievement pair.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| UserAchievement_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| UserAchievement_AwardedAt | TIMESTAMPTZ | 8 bytes | NOT NULL | Time the achievement was awarded. |
| UserAchievement_AchiId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated achievement. References public.ACHIEVEMENTS.Achievement_ID. |
| UserAchievement_UserId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated user. References public.USERS.User_ID. |

Composite unique: UserAchievement_UserId, UserAchievement_AchiId.

### public.SHOP_ITEMS

Available cosmetic shop products, frontend asset identifiers and XP prices.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| ShopItem_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| ShopItem_Name | VARCHAR | 100 chars | NOT NULL | Cosmetic item name. |
| ShopItem_Type | VARCHAR | 20 chars | NOT NULL | Shop cosmetic category. |
| ShopItem_XpCost | INTEGER | 4 bytes | NOT NULL | Configured XP cost. |
| ShopItem_Asset | VARCHAR | 100 chars | NOT NULL | Frontend identifier used to render the cosmetic. |

Application choices: ShopItem_Type = avatar, theme, title.

### public.USER_INVENTORIES

Purchased cosmetic items and their equipped state for each user.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Inventory_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Inventory_PurchasedAt | TIMESTAMPTZ | 8 bytes | NOT NULL | Time the cosmetic was purchased. |
| Inventory_IsEquipped | BOOLEAN | 1 byte | NOT NULL | Whether the owned cosmetic is equipped. |
| Inventory_ItemId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated item. References public.SHOP_ITEMS.ShopItem_ID. |
| Inventory_UserId (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated user. References public.USERS.User_ID. |

Composite unique: Inventory_UserId, Inventory_ItemId.

### public.CURRICULUM_DOCUMENTS

Grade/domain-tagged text chunks used as retrieval source material.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| CurrDoc_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| CurrDoc_GradeLevel | VARCHAR | 50 chars | NOT NULL | Curriculum or class grade level. |
| CurrDoc_Filename | VARCHAR | 255 chars | NOT NULL | Name of the source document from which the chunk was indexed. |
| CurrDoc_ChunkIndex | INTEGER | 4 bytes | NOT NULL | Chunk sequence index in the source document. |
| CurrDoc_Content | TEXT | Variable | NOT NULL | Retrieved curriculum text for this source chunk. |
| CurrDoc_UploadedAt | TIMESTAMPTZ | 8 bytes | NOT NULL | Time the source chunk was stored. |
| domain | VARCHAR | 80 chars | NOT NULL | Mathematics domain used for content organization and retrieval filtering. |

### public.DOCUMENT_EMBEDDINGS

One stored embedding vector and model version for each curriculum text chunk.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Embed_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Embed_DocId (FK, UK) | UUID | 16 bytes | NOT NULL | Reference to the associated document. References public.CURRICULUM_DOCUMENTS.CurrDoc_ID. Unique. |
| Embed_CreatedAt | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| Embed_Vector | JSONB | Variable | NOT NULL | Numeric embedding vector stored as JSONB; not a native PostgreSQL vector column. |
| Embed_ModelVersion | VARCHAR | 100 chars | NOT NULL | Embedding model/version identifier. |

### public.TELEMETRY_LOGS

Recorded AI endpoint execution, usage, success and optional cost/school provenance.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| Tele_ID (PK) | UUID | 16 bytes | NOT NULL | Unique record identifier. |
| Tele_Endpoint | VARCHAR | 255 chars | NOT NULL | Instrumented AI endpoint/request category. |
| Tele_LatencyMs | INTEGER | 4 bytes | NOT NULL | Recorded request duration in milliseconds. |
| Tele_TokenCount | INTEGER | 4 bytes | NOT NULL | Recorded aggregate token count. |
| Tele_Timestamp | TIMESTAMPTZ | 8 bytes | NOT NULL | Server-recorded event/request timestamp. |
| Tele_IsSuccess | BOOLEAN | 1 byte | NOT NULL | Whether the instrumented request succeeded. |
| Tele_ErrorMsg | TEXT | Variable | NULL | Recorded request error text, if present. |
| estimated_cost_usd | NUMERIC | 18,8 | NULL | Configured estimated request cost in US dollars; not a provider billing receipt. |
| input_tokens | INTEGER | 4 bytes | NULL | Recorded input token usage, when available. |
| model_name | VARCHAR | 100 chars | NOT NULL | Reported generation model name. |
| output_tokens | INTEGER | 4 bytes | NULL | Recorded output token usage, when available. |
| pricing_version | VARCHAR | 100 chars | NOT NULL | Pricing configuration version used for the estimate. |
| school_id (FK) | UUID | 16 bytes | NULL | Reference to the associated school. References public.SCHOOLS.School_ID. |

Database check: CHECK ((input_tokens >= 0)).

Database check: CHECK ((output_tokens >= 0)).

### public.sinag_core_admininvitation

Hashed, expiring invitations for school-administrator onboarding.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| email | VARCHAR | 254 chars | NOT NULL | Email address. |
| token_hash (UK) | VARCHAR | 64 chars | NOT NULL | One-way token hash used for verification; not the raw token. Unique. |
| expires_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Expiry/deadline timestamp. |
| used_at | TIMESTAMPTZ | 8 bytes | NULL | Time the one-time invitation was consumed. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Record creation timestamp. |
| created_by_id (FK) | UUID | 16 bytes | NOT NULL | User who created or issued this record. References public.USERS.User_ID. |
| school_id (FK) | UUID | 16 bytes | NULL | Reference to the associated school. References public.SCHOOLS.School_ID. |
| school_name | VARCHAR | 150 chars | NOT NULL | School name supplied on the invitation. |

## Django join and support tables

### public.django_admin_log

Django administration audit entries for changes to registered objects.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | INTEGER | 4 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| action_time | TIMESTAMPTZ | 8 bytes | NOT NULL | Time the Django admin action occurred. |
| object_id | TEXT | Variable | NULL | Identifier of the affected admin object, stored as text. |
| object_repr | VARCHAR | 200 chars | NOT NULL | Saved display label of the affected object. |
| action_flag | SMALLINT | 2 bytes | NOT NULL | Django admin action category code. |
| change_message | TEXT | Variable | NOT NULL | Recorded admin change details. |
| content_type_id (FK) | INTEGER | 4 bytes | NULL | Reference to the associated content type. References public.django_content_type.id. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated user. References public.USERS.User_ID. |

Database check: CHECK ((action_flag >= 0)).

Application choices: action_flag = 1, 2, 3.

### public.auth_permission

Django permissions attached to model/content types.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | INTEGER | 4 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| name | VARCHAR | 255 chars | NOT NULL | Human-readable permission label. |
| content_type_id (FK) | INTEGER | 4 bytes | NOT NULL | Reference to the associated content type. References public.django_content_type.id. |
| codename | VARCHAR | 100 chars | NOT NULL | Machine-readable permission codename. |

Composite unique: content_type_id, codename.

### public.auth_group_permissions

Django many-to-many association table. Each declared pair is stored once.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| group_id (FK) | INTEGER | 4 bytes | NOT NULL | Reference to the associated group. References public.auth_group.id. |
| permission_id (FK) | INTEGER | 4 bytes | NOT NULL | Reference to the associated permission. References public.auth_permission.id. |

Composite unique: group_id, permission_id.

### public.auth_group

Django permission groups.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | INTEGER | 4 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| name (UK) | VARCHAR | 150 chars | NOT NULL | Django permission-group name. Unique. |

### public.django_content_type

Django registry of installed model/content types.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | INTEGER | 4 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| app_label | VARCHAR | 100 chars | NOT NULL | Django application label. |
| model | VARCHAR | 100 chars | NOT NULL | Django model identifier. |

Composite unique: app_label, model.

### public.django_session

Django framework session storage; distinct from SINAG login-event SESSIONS.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| session_key (PK) | VARCHAR | 40 chars | NOT NULL | Framework session identifier. |
| session_data | TEXT | Variable | NOT NULL | Encoded Django session payload. |
| expire_date | TIMESTAMPTZ | 8 bytes | NOT NULL | Framework session expiry time. |

### public.USERS_groups

Django many-to-many association table. Each declared pair is stored once.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| sinaguser_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated sinaguser. References public.USERS.User_ID. |
| group_id (FK) | INTEGER | 4 bytes | NOT NULL | Reference to the associated group. References public.auth_group.id. |

Composite unique: sinaguser_id, group_id.

### public.USERS_user_permissions

Django many-to-many association table. Each declared pair is stored once.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| sinaguser_id (FK) | UUID | 16 bytes | NOT NULL | Reference to the associated sinaguser. References public.USERS.User_ID. |
| permission_id (FK) | INTEGER | 4 bytes | NOT NULL | Reference to the associated permission. References public.auth_permission.id. |

Composite unique: sinaguser_id, permission_id.

### public.django_migrations

Django migration application history.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Unique record identifier. Database identity-generated. |
| app | VARCHAR | 255 chars | NOT NULL | Django application whose migration was applied. |
| name | VARCHAR | 255 chars | NOT NULL | Applied migration name. |
| applied | TIMESTAMPTZ | 8 bytes | NOT NULL | Time the migration was applied. |

## Public schema ERD relationships

| Child table and FK | Referenced parent | Parents per child | Children per parent | Delete policies |
| --- | --- | --- | --- | --- |
| USERS.User_CreatedBy | USERS.User_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| USERS.User_SchoId | SCHOOLS.School_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| SESSIONS.Session_UserId | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| SESSIONS.school_id | SCHOOLS.School_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| sinag_core_remembereddevice.user_id | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_passwordresetotp.user_id | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| CLASSES.Class_UserId | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| ENROLLMENTS.Enrollment_ClasId | CLASSES.Class_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| ENROLLMENTS.Enrollment_UserId | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| SKILLS.Skill_SkilId | SKILLS.Skill_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| LESSON_MODULES.Module_ClassId | CLASSES.Class_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| LESSON_MODULES.Module_PrereqId | LESSON_MODULES.Module_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| LESSON_MODULES.Module_SkillId | SKILLS.Skill_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| LESSON_ITEMS.Item_ModuleId | LESSON_MODULES.Module_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| LESSON_ITEMS.Item_QuestId | QUEST_LINES.Quest_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| LESSON_ITEMS.Item_ReviewerId | USERS.User_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| LESSON_ITEM_PROGRESS.ItemProg_ItemId | LESSON_ITEMS.Item_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| LESSON_ITEM_PROGRESS.ItemProg_UserId | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| QUEST_LINES.Quest_ClassId | CLASSES.Class_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| QUEST_LINES.Quest_SkilId | SKILLS.Skill_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| QUEST_LINES.created_by_id | USERS.User_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| QUEST_PROGRESS.Prog_Class | CLASSES.Class_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| QUEST_PROGRESS.Prog_Quest | QUEST_LINES.Quest_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| QUEST_PROGRESS.Prog_Student | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_questassignment.class_ref_id | CLASSES.Class_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_questassignment.quest_id | QUEST_LINES.Quest_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_questassignment.target_student_id | USERS.User_ID | 0..1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_rewardledger.user_id | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_classskillprerequisite.class_ref_id | CLASSES.Class_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_classskillprerequisite.required_skill_id | SKILLS.Skill_ID | 1 | 0..many | ORM PROTECT; DB NO ACTION |
| sinag_core_classskillprerequisite.skill_id | SKILLS.Skill_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_learningaccessoverride.assignment_id | sinag_core_questassignment.id | 0..1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_learningaccessoverride.granted_by_id | USERS.User_ID | 1 | 0..many | ORM PROTECT; DB NO ACTION |
| sinag_core_learningaccessoverride.module_id | LESSON_MODULES.Module_ID | 0..1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_learningaccessoverride.student_id | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_questattempt.assignment_id | sinag_core_questassignment.id | 0..1 | 0..many | ORM PROTECT; DB NO ACTION |
| sinag_core_questattempt.class_ref_id | CLASSES.Class_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_questattempt.item_id | LESSON_ITEMS.Item_ID | 0..1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_questattempt.quest_id | QUEST_LINES.Quest_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_questattempt.student_id | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_modulecompletion.module_id | LESSON_MODULES.Module_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_modulecompletion.student_id | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| PROBLEMS.Problem_QuesId | QUEST_LINES.Quest_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| SCAFFOLDED_STEPS.Step_ProblemId | PROBLEMS.Problem_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| SCAFFOLDED_STEPS.Step_SkilId | SKILLS.Skill_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| HINTS.Hint_ScafId | SCAFFOLDED_STEPS.Step_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| HINTS.attempt_id | sinag_core_questattempt.id | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| HINTS.student_id | USERS.User_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| USER_MASTERY.Mastery_SkilId | SKILLS.Skill_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| USER_MASTERY.Mastery_UserId | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| INTERACTIONS.Interaction_StepId | SCAFFOLDED_STEPS.Step_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| INTERACTIONS.Interaction_UserId | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| INTERACTIONS.attempt_id | sinag_core_questattempt.id | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| LESSON_TEMPLATES.Template_ApprovedBy | USERS.User_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| LESSON_TEMPLATES.Template_SkilId | SKILLS.Skill_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| LESSON_TEMPLATES.created_by_id | USERS.User_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| LESSON_TEMPLATES.published_quest_id | QUEST_LINES.Quest_ID | 0..1 | 0..1 | ORM SET_NULL; DB NO ACTION |
| LESSON_TEMPLATES.remediation_id | sinag_core_remediationplan.id | 0..1 | 0..many | ORM CASCADE; DB NO ACTION |
| LESSON_TEMPLATES.target_class_id | CLASSES.Class_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| sinag_core_remediationplan.followup_assignment_id | sinag_core_questassignment.id | 0..1 | 0..1 | ORM SET_NULL; DB NO ACTION |
| sinag_core_remediationplan.followup_attempt_id | sinag_core_questattempt.id | 0..1 | 0..1 | ORM SET_NULL; DB NO ACTION |
| sinag_core_remediationplan.practice_assignment_id | sinag_core_questassignment.id | 0..1 | 0..1 | ORM SET_NULL; DB NO ACTION |
| sinag_core_remediationplan.practice_attempt_id | sinag_core_questattempt.id | 0..1 | 0..1 | ORM SET_NULL; DB NO ACTION |
| sinag_core_remediationplan.released_by_id | USERS.User_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| sinag_core_remediationplan.source_attempt_id | sinag_core_questattempt.id | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| sinag_core_remediationplan.skill_id | SKILLS.Skill_ID | 1 | 0..many | ORM PROTECT; DB NO ACTION |
| LESSON_REVIEW_QUEUE.Queue_ReviewedBy | USERS.User_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| LESSON_REVIEW_QUEUE.Queue_SkilId | SKILLS.Skill_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| LESSON_REVIEW_QUEUE.Queue_TempId | LESSON_TEMPLATES.Template_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| USER_ACHIEVEMENTS.UserAchievement_AchiId | ACHIEVEMENTS.Achievement_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| USER_ACHIEVEMENTS.UserAchievement_UserId | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| USER_INVENTORIES.Inventory_ItemId | SHOP_ITEMS.ShopItem_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| USER_INVENTORIES.Inventory_UserId | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| DOCUMENT_EMBEDDINGS.Embed_DocId | CURRICULUM_DOCUMENTS.CurrDoc_ID | 1 | 0..1 | ORM CASCADE; DB NO ACTION |
| TELEMETRY_LOGS.school_id | SCHOOLS.School_ID | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| sinag_core_admininvitation.created_by_id | USERS.User_ID | 1 | 0..many | ORM PROTECT; DB NO ACTION |
| sinag_core_admininvitation.school_id | SCHOOLS.School_ID | 0..1 | 0..many | ORM CASCADE; DB NO ACTION |
| django_admin_log.content_type_id | django_content_type.id | 0..1 | 0..many | ORM SET_NULL; DB NO ACTION |
| django_admin_log.user_id | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| auth_permission.content_type_id | django_content_type.id | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| auth_group_permissions.permission_id | auth_permission.id | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| auth_group_permissions.group_id | auth_group.id | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| USERS_groups.group_id | auth_group.id | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| USERS_groups.sinaguser_id | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| USERS_user_permissions.permission_id | auth_permission.id | 1 | 0..many | ORM CASCADE; DB NO ACTION |
| USERS_user_permissions.sinaguser_id | USERS.User_ID | 1 | 0..many | ORM CASCADE; DB NO ACTION |

## Supabase auth tables

### auth.audit_log_entries

Supabase Auth managed authentication infrastructure. Table audit log entries.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| instance_id | UUID | 16 bytes | NULL | Platform-managed instance id field. |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| payload | JSON | Variable | NULL | Platform message/event payload. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| ip_address | VARCHAR | 64 chars | NOT NULL | Platform-managed ip address field. |

### auth.custom_oauth_providers

Supabase Auth managed authentication infrastructure. Table custom oauth providers.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| provider_type | TEXT | Variable | NOT NULL | Platform-managed provider type field. |
| identifier (UK) | TEXT | Variable | NOT NULL | Platform-managed identifier field. Unique. |
| name | TEXT | Variable | NOT NULL | Platform-managed name field. |
| client_id | TEXT | Variable | NOT NULL | Platform-managed client id field. |
| client_secret | TEXT | Variable | NOT NULL | Platform-managed client secret field. |
| acceptable_client_ids | text[] | Variable | NOT NULL | Platform-managed acceptable client ids field. |
| scopes | text[] | Variable | NOT NULL | Platform-managed scopes field. |
| pkce_enabled | BOOLEAN | 1 byte | NOT NULL | Platform-managed pkce enabled field. |
| attribute_mapping | JSONB | Variable | NOT NULL | Platform-managed attribute mapping field. |
| authorization_params | JSONB | Variable | NOT NULL | Platform-managed authorization params field. |
| enabled | BOOLEAN | 1 byte | NOT NULL | Platform-managed enabled field. |
| email_optional | BOOLEAN | 1 byte | NOT NULL | Platform-managed email optional field. |
| issuer | TEXT | Variable | NULL | Platform-managed issuer field. |
| discovery_url | TEXT | Variable | NULL | Platform-managed discovery url field. |
| skip_nonce_check | BOOLEAN | 1 byte | NOT NULL | Platform-managed skip nonce check field. |
| cached_discovery | JSONB | Variable | NULL | Platform-managed cached discovery field. |
| discovery_cached_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed discovery cached at field. |
| authorization_url | TEXT | Variable | NULL | Platform-managed authorization url field. |
| token_url | TEXT | Variable | NULL | Platform-managed token url field. |
| userinfo_url | TEXT | Variable | NULL | Platform-managed userinfo url field. |
| jwks_uri | TEXT | Variable | NULL | Platform-managed jwks uri field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |
| custom_claims_allowlist | text[] | Variable | NOT NULL | Platform-managed custom claims allowlist field. |

Database check: CHECK (((authorization_url IS NULL) OR (authorization_url ~~ 'https://%'::text))).

Database check: CHECK (((authorization_url IS NULL) OR (char_length(authorization_url) <= 2048))).

Database check: CHECK (((char_length(client_id) >= 1) AND (char_length(client_id) <= 512))).

Database check: CHECK (((discovery_url IS NULL) OR (char_length(discovery_url) <= 2048))).

Database check: CHECK ((identifier ~ '^[a-z0-9][a-z0-9:-]{0,48}[a-z0-9]$'::text)).

Database check: CHECK (((issuer IS NULL) OR ((char_length(issuer) >= 1) AND (char_length(issuer) <= 2048)))).

Database check: CHECK (((jwks_uri IS NULL) OR (jwks_uri ~~ 'https://%'::text))).

Database check: CHECK (((jwks_uri IS NULL) OR (char_length(jwks_uri) <= 2048))).

Database check: CHECK (((char_length(name) >= 1) AND (char_length(name) <= 100))).

Database check: CHECK (((provider_type <> 'oauth2'::text) OR ((authorization_url IS NOT NULL) AND (token_url IS NOT NULL) AND (userinfo_url IS NOT NULL)))).

Database check: CHECK (((provider_type <> 'oidc'::text) OR (discovery_url IS NULL) OR (discovery_url ~~ 'https://%'::text))).

Database check: CHECK (((provider_type <> 'oidc'::text) OR (issuer IS NULL) OR (issuer ~~ 'https://%'::text))).

Database check: CHECK (((provider_type <> 'oidc'::text) OR (issuer IS NOT NULL))).

Database check: CHECK ((provider_type = ANY (ARRAY['oauth2'::text, 'oidc'::text]))).

Database check: CHECK (((token_url IS NULL) OR (token_url ~~ 'https://%'::text))).

Database check: CHECK (((token_url IS NULL) OR (char_length(token_url) <= 2048))).

Database check: CHECK (((userinfo_url IS NULL) OR (userinfo_url ~~ 'https://%'::text))).

Database check: CHECK (((userinfo_url IS NULL) OR (char_length(userinfo_url) <= 2048))).

### auth.flow_state

Supabase Auth managed authentication infrastructure. Table flow state.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| user_id | UUID | 16 bytes | NULL | Platform-managed user id field. |
| auth_code | TEXT | Variable | NULL | Platform-managed auth code field. |
| code_challenge_method | auth.code_challenge_method | 4 bytes | NULL | Platform-managed code challenge method field. |
| code_challenge | TEXT | Variable | NULL | Platform-managed code challenge field. |
| provider_type | TEXT | Variable | NOT NULL | Platform-managed provider type field. |
| provider_access_token | TEXT | Variable | NULL | Platform-managed provider access token field. |
| provider_refresh_token | TEXT | Variable | NULL | Platform-managed provider refresh token field. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| authentication_method | TEXT | Variable | NOT NULL | Platform-managed authentication method field. |
| auth_code_issued_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed auth code issued at field. |
| invite_token | TEXT | Variable | NULL | Platform-managed invite token field. |
| referrer | TEXT | Variable | NULL | Platform-managed referrer field. |
| oauth_client_state_id | UUID | 16 bytes | NULL | Platform-managed oauth client state id field. |
| linking_target_id | UUID | 16 bytes | NULL | Platform-managed linking target id field. |
| email_optional | BOOLEAN | 1 byte | NOT NULL | Platform-managed email optional field. |

Database enum values: code_challenge_method = s256, plain.

### auth.identities

Supabase Auth managed authentication infrastructure. Table identities.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| provider_id | TEXT | Variable | NOT NULL | Platform-managed provider id field. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed user id field. References auth.users.id. |
| identity_data | JSONB | Variable | NOT NULL | Platform identity-provider metadata. |
| provider | TEXT | Variable | NOT NULL | Platform-managed provider field. |
| last_sign_in_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed last sign in at field. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| email | TEXT | Variable | NULL | Auth: Email is a generated column that references the optional email property in the identity_data Database-generated column. |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |

Composite unique: provider_id, provider.

### auth.instances

Supabase Auth managed authentication infrastructure. Table instances.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| uuid | UUID | 16 bytes | NULL | Platform-managed uuid field. |
| raw_base_config | TEXT | Variable | NULL | Platform-managed raw base config field. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |

### auth.mfa_amr_claims

Supabase Auth managed authentication infrastructure. Table mfa amr claims.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| session_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed session id field. References auth.sessions.id. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |
| authentication_method | TEXT | Variable | NOT NULL | Platform-managed authentication method field. |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |

Composite unique: session_id, authentication_method.

### auth.mfa_challenges

Supabase Auth managed authentication infrastructure. Table mfa challenges.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| factor_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed factor id field. References auth.mfa_factors.id. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| verified_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed verified at field. |
| ip_address | inet | Variable | NOT NULL | Platform-managed ip address field. |
| otp_code | TEXT | Variable | NULL | Platform challenge code field; distinct from SINAG password-reset storage. |
| web_authn_session_data | JSONB | Variable | NULL | Platform-managed web authn session data field. |

### auth.mfa_factors

Supabase Auth managed authentication infrastructure. Table mfa factors.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed user id field. References auth.users.id. |
| friendly_name | TEXT | Variable | NULL | Platform-managed friendly name field. |
| factor_type | auth.factor_type | 4 bytes | NOT NULL | Platform-managed factor type field. |
| status | auth.factor_status | 4 bytes | NOT NULL | Platform-managed status field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |
| secret | TEXT | Variable | NULL | Platform-managed secret/ciphertext field; no values were read for this document. |
| phone | TEXT | Variable | NULL | Platform account phone number. |
| last_challenged_at (UK) | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed last challenged at field. Unique when non-NULL. |
| web_authn_credential | JSONB | Variable | NULL | Platform-managed web authn credential field. |
| web_authn_aaguid | UUID | 16 bytes | NULL | Platform-managed web authn aaguid field. |
| last_webauthn_challenge_data | JSONB | Variable | NULL | Stores the latest WebAuthn challenge data including attestation/assertion for customer verification |

Unique index: CREATE UNIQUE INDEX mfa_factors_user_friendly_name_unique ON auth.mfa_factors USING btree (friendly_name, user_id) WHERE (TRIM(BOTH FROM friendly_name) <> ''::text).

Unique index: CREATE UNIQUE INDEX unique_phone_factor_per_user ON auth.mfa_factors USING btree (user_id, phone).

Database enum values: factor_type = totp, webauthn, phone, recovery_code; status = unverified, verified.

### auth.mfa_recovery_code_sets

Supabase Auth managed authentication infrastructure. Table mfa recovery code sets.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| user_id (FK, UK) | UUID | 16 bytes | NOT NULL | Platform-managed user id field. References auth.users.id. Unique. |
| mfa_factor_id (FK, UK) | UUID | 16 bytes | NOT NULL | Platform-managed mfa factor id field. References auth.mfa_factors.id. Unique. |
| failed_verification_count | INTEGER | 4 bytes | NOT NULL | Platform-managed failed verification count field. |
| verification_locked_until | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed verification locked until field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |

Database check: CHECK ((failed_verification_count >= 0)).

### auth.mfa_recovery_codes

Supabase Auth managed authentication infrastructure. Table mfa recovery codes.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| mfa_recovery_code_set_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed mfa recovery code set id field. References auth.mfa_recovery_code_sets.id. |
| code_hash | TEXT | Variable | NOT NULL | Hash of a recovery code. |
| consumed_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed consumed at field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |

### auth.oauth_authorizations

Supabase Auth managed authentication infrastructure. Table oauth authorizations.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| authorization_id (UK) | TEXT | Variable | NOT NULL | Platform-managed authorization id field. Unique. |
| client_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed client id field. References auth.oauth_clients.id. |
| user_id (FK) | UUID | 16 bytes | NULL | Platform-managed user id field. References auth.users.id. |
| redirect_uri | TEXT | Variable | NOT NULL | Platform-managed redirect uri field. |
| scope | TEXT | Variable | NOT NULL | Platform-managed scope field. |
| state | TEXT | Variable | NULL | Platform-managed state field. |
| resource | TEXT | Variable | NULL | Platform-managed resource field. |
| code_challenge | TEXT | Variable | NULL | Platform-managed code challenge field. |
| code_challenge_method | auth.code_challenge_method | 4 bytes | NULL | Platform-managed code challenge method field. |
| response_type | auth.oauth_response_type | 4 bytes | NOT NULL | Platform-managed response type field. |
| status | auth.oauth_authorization_status | 4 bytes | NOT NULL | Platform-managed status field. |
| authorization_code (UK) | TEXT | Variable | NULL | Platform-managed authorization code field. Unique when non-NULL. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| expires_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed expires at field. |
| approved_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed approved at field. |
| nonce | TEXT | Variable | NULL | Platform nonce value. |

Database check: CHECK ((char_length(authorization_code) <= 255)).

Database check: CHECK ((char_length(code_challenge) <= 128)).

Database check: CHECK ((expires_at > created_at)).

Database check: CHECK ((char_length(nonce) <= 255)).

Database check: CHECK ((char_length(redirect_uri) <= 2048)).

Database check: CHECK ((char_length(resource) <= 2048)).

Database check: CHECK ((char_length(scope) <= 4096)).

Database check: CHECK ((char_length(state) <= 4096)).

Database enum values: code_challenge_method = s256, plain; response_type = code; status = pending, approved, denied, expired.

### auth.oauth_client_states

Supabase Auth managed authentication infrastructure. Table oauth client states.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| provider_type | TEXT | Variable | NOT NULL | Platform-managed provider type field. |
| code_verifier | TEXT | Variable | NULL | Platform-managed code verifier field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |

### auth.oauth_clients

Supabase Auth managed authentication infrastructure. Table oauth clients.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| client_secret_hash | TEXT | Variable | NULL | Hash of an OAuth client secret. |
| registration_type | auth.oauth_registration_type | 4 bytes | NOT NULL | Platform-managed registration type field. |
| redirect_uris | TEXT | Variable | NOT NULL | Platform-managed redirect uris field. |
| grant_types | TEXT | Variable | NOT NULL | Platform-managed grant types field. |
| client_name | TEXT | Variable | NULL | Platform-managed client name field. |
| client_uri | TEXT | Variable | NULL | Platform-managed client uri field. |
| logo_uri | TEXT | Variable | NULL | Platform-managed logo uri field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |
| deleted_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed deleted at field. |
| client_type | auth.oauth_client_type | 4 bytes | NOT NULL | Platform-managed client type field. |
| token_endpoint_auth_method | TEXT | Variable | NOT NULL | Platform-managed token endpoint auth method field. |

Database check: CHECK ((char_length(client_name) <= 1024)).

Database check: CHECK ((char_length(client_uri) <= 2048)).

Database check: CHECK ((char_length(logo_uri) <= 2048)).

Database check: CHECK ((token_endpoint_auth_method = ANY (ARRAY['client_secret_basic'::text, 'client_secret_post'::text, 'none'::text]))).

Database enum values: registration_type = dynamic, manual; client_type = public, confidential.

### auth.oauth_consents

Supabase Auth managed authentication infrastructure. Table oauth consents.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed user id field. References auth.users.id. |
| client_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed client id field. References auth.oauth_clients.id. |
| scopes | TEXT | Variable | NOT NULL | Platform-managed scopes field. |
| granted_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed granted at field. |
| revoked_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed revoked at field. |

Database check: CHECK (((revoked_at IS NULL) OR (revoked_at >= granted_at))).

Database check: CHECK ((char_length(scopes) <= 2048)).

Database check: CHECK ((char_length(TRIM(BOTH FROM scopes)) > 0)).

Composite unique: user_id, client_id.

### auth.one_time_tokens

Supabase Auth managed authentication infrastructure. Table one time tokens.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed user id field. References auth.users.id. |
| token_type | auth.one_time_token_type | 4 bytes | NOT NULL | Platform-managed token type field. |
| token_hash | TEXT | Variable | NOT NULL | Platform-managed token hash field. |
| relates_to | TEXT | Variable | NOT NULL | Platform-managed relates to field. |
| created_at | TIMESTAMP | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMP | 8 bytes | NOT NULL | Platform-managed updated at field. |
| expires_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed expires at field. |

Database check: CHECK ((char_length(token_hash) > 0)).

Unique index: CREATE UNIQUE INDEX one_time_tokens_user_id_token_type_key ON auth.one_time_tokens USING btree (user_id, token_type).

Database enum values: token_type = confirmation_token, reauthentication_token, recovery_token, email_change_token_new, email_change_token_current, phone_change_token.

### auth.refresh_tokens

Supabase Auth managed authentication infrastructure. Table refresh tokens.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| instance_id | UUID | 16 bytes | NULL | Platform-managed instance id field. |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Platform-managed id field. |
| token (UK) | VARCHAR | 255 chars | NULL | Platform authentication token field. Unique when non-NULL. |
| user_id | VARCHAR | 255 chars | NULL | Platform-managed user id field. |
| revoked | BOOLEAN | 1 byte | NULL | Platform-managed revoked field. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| parent | VARCHAR | 255 chars | NULL | Platform-managed parent field. |
| session_id (FK) | UUID | 16 bytes | NULL | Platform-managed session id field. References auth.sessions.id. |

### auth.saml_providers

Supabase Auth managed authentication infrastructure. Table saml providers.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| sso_provider_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed sso provider id field. References auth.sso_providers.id. |
| entity_id (UK) | TEXT | Variable | NOT NULL | Platform-managed entity id field. Unique. |
| metadata_xml | TEXT | Variable | NOT NULL | Platform-managed metadata xml field. |
| metadata_url | TEXT | Variable | NULL | Platform-managed metadata url field. |
| attribute_mapping | JSONB | Variable | NULL | Platform-managed attribute mapping field. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| name_id_format | TEXT | Variable | NULL | Platform-managed name id format field. |

Database check: CHECK ((char_length(entity_id) > 0)).

Database check: CHECK (((metadata_url = NULL::text) OR (char_length(metadata_url) > 0))).

Database check: CHECK ((char_length(metadata_xml) > 0)).

### auth.saml_relay_states

Supabase Auth managed authentication infrastructure. Table saml relay states.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| sso_provider_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed sso provider id field. References auth.sso_providers.id. |
| request_id | TEXT | Variable | NOT NULL | Platform-managed request id field. |
| for_email | TEXT | Variable | NULL | Platform-managed for email field. |
| redirect_to | TEXT | Variable | NULL | Platform-managed redirect to field. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| flow_state_id (FK) | UUID | 16 bytes | NULL | Platform-managed flow state id field. References auth.flow_state.id. |

Database check: CHECK ((char_length(request_id) > 0)).

### auth.schema_migrations

Supabase Auth managed authentication infrastructure. Table schema migrations.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| version (PK) | VARCHAR | 255 chars | NOT NULL | Platform schema or object version. |

### auth.scim_tokens

Supabase Auth managed authentication infrastructure. Table scim tokens.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| sso_provider_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed sso provider id field. References auth.sso_providers.id. |
| token_hash | TEXT | Variable | NOT NULL | Platform-managed token hash field. |
| prefix | TEXT | Variable | NOT NULL | Platform-managed prefix field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| expires_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed expires at field. |
| revoked_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed revoked at field. |
| last_used_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed last used at field. |

Database check: CHECK (((expires_at IS NULL) OR (expires_at > created_at))).

Database check: CHECK (((revoked_at IS NULL) OR (revoked_at >= created_at))).

Database check: CHECK ((token_hash ~ '^[0-9a-f]{64}$'::text)).

Unique index: CREATE UNIQUE INDEX scim_tokens_token_hash_key ON auth.scim_tokens USING btree (token_hash).

### auth.scim_users

Supabase Auth managed authentication infrastructure. Table scim users.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| sso_provider_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed sso provider id field. References auth.sso_providers.id. |
| user_id (FK) | UUID | 16 bytes | NULL | Platform-managed user id field. References auth.users.id. |
| resource | JSONB | Variable | NOT NULL | Platform-managed resource field. |
| user_name | TEXT | Variable | NOT NULL | Platform-managed user name field. Database-generated column. |
| external_id | TEXT | Variable | NULL | Platform-managed external id field. Database-generated column. |
| active | BOOLEAN | 1 byte | NOT NULL | Platform-managed active field. Database-generated column. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |
| deleted_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed deleted at field. |

Unique index: CREATE UNIQUE INDEX scim_users_external_id_key ON auth.scim_users USING btree (sso_provider_id, external_id) WHERE ((external_id IS NOT NULL) AND (deleted_at IS NULL)).

Unique index: CREATE UNIQUE INDEX scim_users_user_name_key ON auth.scim_users USING btree (sso_provider_id, user_name) WHERE (deleted_at IS NULL).

### auth.sessions

Supabase Auth managed authentication infrastructure. Table sessions.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed user id field. References auth.users.id. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| factor_id | UUID | 16 bytes | NULL | Platform-managed factor id field. |
| aal | auth.aal_level | 4 bytes | NULL | Platform-managed aal field. |
| not_after | TIMESTAMPTZ | 8 bytes | NULL | Auth: Not after is a nullable column that contains a timestamp after which the session should be regarded as expired. |
| refreshed_at | TIMESTAMP | 8 bytes | NULL | Platform-managed refreshed at field. |
| user_agent | TEXT | Variable | NULL | Platform-managed user agent field. |
| ip | inet | Variable | NULL | Platform-managed ip field. |
| tag | TEXT | Variable | NULL | Platform-managed tag field. |
| oauth_client_id (FK) | UUID | 16 bytes | NULL | Platform-managed oauth client id field. References auth.oauth_clients.id. |
| refresh_token_hmac_key | TEXT | Variable | NULL | Holds a HMAC-SHA256 key used to sign refresh tokens for this session. |
| refresh_token_counter | BIGINT | 8 bytes | NULL | Holds the ID (counter) of the last issued refresh token. |
| scopes | TEXT | Variable | NULL | Platform-managed scopes field. |

Database check: CHECK ((char_length(scopes) <= 4096)).

Database enum values: aal = aal1, aal2, aal3.

### auth.sso_domains

Supabase Auth managed authentication infrastructure. Table sso domains.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| sso_provider_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed sso provider id field. References auth.sso_providers.id. |
| domain | TEXT | Variable | NOT NULL | Platform-managed domain field. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |

Database check: CHECK ((char_length(domain) > 0)).

Unique index: CREATE UNIQUE INDEX sso_domains_domain_idx ON auth.sso_domains USING btree (lower(domain)).

### auth.sso_providers

Supabase Auth managed authentication infrastructure. Table sso providers.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| resource_id | TEXT | Variable | NULL | Auth: Uniquely identifies a SSO provider according to a user-chosen resource ID (case insensitive), useful in infrastructure as code. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| disabled | BOOLEAN | 1 byte | NULL | Platform-managed disabled field. |

Database check: CHECK (((resource_id = NULL::text) OR (char_length(resource_id) > 0))).

Unique index: CREATE UNIQUE INDEX sso_providers_resource_id_idx ON auth.sso_providers USING btree (lower(resource_id)).

### auth.users

Supabase Auth managed authentication infrastructure. Table users.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| instance_id | UUID | 16 bytes | NULL | Platform-managed instance id field. |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| aud | VARCHAR | 255 chars | NULL | Platform-managed aud field. |
| role | VARCHAR | 255 chars | NULL | Platform-managed role field. |
| email | VARCHAR | 255 chars | NULL | Platform account email. |
| encrypted_password | VARCHAR | 255 chars | NULL | Platform authentication password hash. |
| email_confirmed_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed email confirmed at field. |
| invited_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed invited at field. |
| confirmation_token | VARCHAR | 255 chars | NULL | Platform email-confirmation token field. |
| confirmation_sent_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed confirmation sent at field. |
| recovery_token | VARCHAR | 255 chars | NULL | Platform account-recovery token field. |
| recovery_sent_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed recovery sent at field. |
| email_change_token_new | VARCHAR | 255 chars | NULL | Platform-managed email change token new field. |
| email_change | VARCHAR | 255 chars | NULL | Platform-managed email change field. |
| email_change_sent_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed email change sent at field. |
| last_sign_in_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed last sign in at field. |
| raw_app_meta_data | JSONB | Variable | NULL | Platform application metadata stored as JSON. |
| raw_user_meta_data | JSONB | Variable | NULL | Platform user metadata stored as JSON. |
| is_super_admin | BOOLEAN | 1 byte | NULL | Platform-managed is super admin field. |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| phone (UK) | TEXT | Variable | NULL | Platform account phone number. Unique when non-NULL. |
| phone_confirmed_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed phone confirmed at field. |
| phone_change | TEXT | Variable | NULL | Platform-managed phone change field. |
| phone_change_token | VARCHAR | 255 chars | NULL | Platform-managed phone change token field. |
| phone_change_sent_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed phone change sent at field. |
| confirmed_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed confirmed at field. Database-generated column. |
| email_change_token_current | VARCHAR | 255 chars | NULL | Platform-managed email change token current field. |
| email_change_confirm_status | SMALLINT | 2 bytes | NULL | Platform-managed email change confirm status field. |
| banned_until | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed banned until field. |
| reauthentication_token | VARCHAR | 255 chars | NULL | Platform-managed reauthentication token field. |
| reauthentication_sent_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed reauthentication sent at field. |
| is_sso_user | BOOLEAN | 1 byte | NOT NULL | Auth: Set this column to true when the account comes from SSO. These accounts can have duplicate emails. |
| deleted_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed deleted at field. |
| is_anonymous | BOOLEAN | 1 byte | NOT NULL | Platform-managed is anonymous field. |

Database check: CHECK (((email_change_confirm_status >= 0) AND (email_change_confirm_status <= 2))).

Unique index: CREATE UNIQUE INDEX confirmation_token_idx ON auth.users USING btree (confirmation_token) WHERE ((confirmation_token)::text !~ '^[0-9 ]*$'::text).

Unique index: CREATE UNIQUE INDEX email_change_token_current_idx ON auth.users USING btree (email_change_token_current) WHERE ((email_change_token_current)::text !~ '^[0-9 ]*$'::text).

Unique index: CREATE UNIQUE INDEX email_change_token_new_idx ON auth.users USING btree (email_change_token_new) WHERE ((email_change_token_new)::text !~ '^[0-9 ]*$'::text).

Unique index: CREATE UNIQUE INDEX reauthentication_token_idx ON auth.users USING btree (reauthentication_token) WHERE ((reauthentication_token)::text !~ '^[0-9 ]*$'::text).

Unique index: CREATE UNIQUE INDEX recovery_token_idx ON auth.users USING btree (recovery_token) WHERE ((recovery_token)::text !~ '^[0-9 ]*$'::text).

Unique index: CREATE UNIQUE INDEX users_email_partial_key ON auth.users USING btree (email) WHERE (is_sso_user = false).

### auth.webauthn_challenges

Supabase Auth managed authentication infrastructure. Table webauthn challenges.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| user_id (FK) | UUID | 16 bytes | NULL | Platform-managed user id field. References auth.users.id. |
| challenge_type | TEXT | Variable | NOT NULL | Platform-managed challenge type field. |
| session_data | JSONB | Variable | NOT NULL | Platform-managed session data field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| expires_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed expires at field. |

Database check: CHECK ((challenge_type = ANY (ARRAY['signup'::text, 'registration'::text, 'authentication'::text]))).

### auth.webauthn_credentials

Supabase Auth managed authentication infrastructure. Table webauthn credentials.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| user_id (FK) | UUID | 16 bytes | NOT NULL | Platform-managed user id field. References auth.users.id. |
| credential_id | BYTEA | Variable | NOT NULL | Platform-managed credential id field. |
| public_key | BYTEA | Variable | NOT NULL | Platform-managed public key field. |
| attestation_type | TEXT | Variable | NOT NULL | Platform-managed attestation type field. |
| aaguid | UUID | 16 bytes | NULL | Platform-managed aaguid field. |
| sign_count | BIGINT | 8 bytes | NOT NULL | Platform-managed sign count field. |
| transports | JSONB | Variable | NOT NULL | Platform-managed transports field. |
| backup_eligible | BOOLEAN | 1 byte | NOT NULL | Platform-managed backup eligible field. |
| backed_up | BOOLEAN | 1 byte | NOT NULL | Platform-managed backed up field. |
| friendly_name | TEXT | Variable | NOT NULL | Platform-managed friendly name field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |
| last_used_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed last used at field. |

Unique index: CREATE UNIQUE INDEX webauthn_credentials_credential_id_key ON auth.webauthn_credentials USING btree (credential_id).

## Supabase storage tables

### storage.buckets

Supabase Storage managed bucket/object infrastructure. Table buckets.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | TEXT | Variable | NOT NULL | Platform-managed id field. |
| name | TEXT | Variable | NOT NULL | Platform-managed name field. |
| owner | UUID | 16 bytes | NULL | Field is deprecated, use owner_id instead |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| public | BOOLEAN | 1 byte | NULL | Whether the bucket is marked public. |
| avif_autodetection | BOOLEAN | 1 byte | NULL | Platform-managed avif autodetection field. |
| file_size_limit | BIGINT | 8 bytes | NULL | Platform-managed file size limit field. |
| allowed_mime_types | text[] | Variable | NULL | Platform-managed allowed mime types field. |
| owner_id | TEXT | Variable | NULL | Platform owner identifier; a foreign key only where explicitly declared. |
| type | storage.buckettype | 4 bytes | NOT NULL | Platform-managed type field. |
| versioning_status | TEXT | Variable | NOT NULL | Platform-managed versioning status field. |
| lifecycle_configuration | JSONB | Variable | NULL | Platform-managed lifecycle configuration field. |
| lifecycle_configuration_generation | UUID | 16 bytes | NULL | Platform-managed lifecycle configuration generation field. |

Database check: CHECK (((lifecycle_configuration IS NULL) = (lifecycle_configuration_generation IS NULL))).

Database check: CHECK (((lifecycle_configuration IS NULL) OR ((jsonb_typeof(lifecycle_configuration) = 'object'::text) AND (lifecycle_configuration ? 'rules'::text) AND
CASE
    WHEN (jsonb_typeof((lifecycle_configuration -> 'rules'::text)) = 'array'::text) THEN ((jsonb_array_length((lifecycle_configuration -> 'rules'::text)) >= 1) AND (jsonb_array_length((lifecycle_configuration -> 'rules'::text)) <= 1000))
    ELSE false
END))).

Database check: CHECK (((type = 'STANDARD'::storage.buckettype) OR ((lifecycle_configuration IS NULL) AND (lifecycle_configuration_generation IS NULL)))).

Database check: CHECK ((versioning_status = 'DISABLED'::text)).

Database check: CHECK (((type = 'STANDARD'::storage.buckettype) OR (versioning_status = 'DISABLED'::text))).

Database check: CHECK ((versioning_status = ANY (ARRAY['DISABLED'::text, 'ENABLED'::text, 'SUSPENDED'::text]))).

Unique index: CREATE UNIQUE INDEX bname ON storage.buckets USING btree (name).

Database enum values: type = STANDARD, ANALYTICS, VECTOR.

### storage.buckets_analytics

Supabase Storage managed bucket/object infrastructure. Table buckets analytics.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| name | TEXT | Variable | NOT NULL | Platform-managed name field. |
| type | storage.buckettype | 4 bytes | NOT NULL | Platform-managed type field. |
| format | TEXT | Variable | NOT NULL | Platform-managed format field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| deleted_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed deleted at field. |

Unique index: CREATE UNIQUE INDEX buckets_analytics_unique_name_idx ON storage.buckets_analytics USING btree (name) WHERE (deleted_at IS NULL).

Database enum values: type = STANDARD, ANALYTICS, VECTOR.

### storage.buckets_vectors

Supabase Storage managed bucket/object infrastructure. Table buckets vectors.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | TEXT | Variable | NOT NULL | Platform-managed id field. |
| type | storage.buckettype | 4 bytes | NOT NULL | Platform-managed type field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |

Database enum values: type = STANDARD, ANALYTICS, VECTOR.

### storage.migrations

Supabase Storage managed bucket/object infrastructure. Table migrations.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | INTEGER | 4 bytes | NOT NULL | Platform-managed id field. |
| name (UK) | VARCHAR | 100 chars | NOT NULL | Platform-managed name field. Unique. |
| hash | VARCHAR | 40 chars | NOT NULL | Platform-managed hash field. |
| executed_at | TIMESTAMP | 8 bytes | NULL | Platform-managed executed at field. |

### storage.objects

Supabase Storage managed bucket/object infrastructure. Table objects.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| bucket_id (FK) | TEXT | Variable | NULL | Storage bucket identifier. References storage.buckets.id. |
| name | TEXT | Variable | NULL | Platform-managed name field. |
| owner | UUID | 16 bytes | NULL | Field is deprecated, use owner_id instead |
| created_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed updated at field. |
| last_accessed_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed last accessed at field. |
| metadata | JSONB | Variable | NULL | Platform-managed metadata field. |
| path_tokens | text[] | Variable | NULL | Stored/generated storage-path segments. Database-generated column. |
| version | TEXT | Variable | NULL | Platform schema or object version. |
| owner_id | TEXT | Variable | NULL | Platform owner identifier; a foreign key only where explicitly declared. |
| user_metadata | JSONB | Variable | NULL | Platform-managed user metadata field. |
| archived_at | TIMESTAMPTZ | 8 bytes | NULL | Platform-managed archived at field. |
| is_delete_marker | BOOLEAN | 1 byte | NOT NULL | Platform-managed is delete marker field. |
| is_versioned | BOOLEAN | 1 byte | NOT NULL | Platform-managed is versioned field. |

Unique index: CREATE UNIQUE INDEX idx_objects_current_version ON storage.objects USING btree (bucket_id, name COLLATE "C") WHERE (archived_at IS NULL).

Unique index: CREATE UNIQUE INDEX idx_objects_null_version ON storage.objects USING btree (bucket_id, name COLLATE "C") WHERE (NOT is_versioned).

Unique index: CREATE UNIQUE INDEX objects_bucket_id_name_version_key ON storage.objects USING btree (bucket_id, name COLLATE "C", version) NULLS NOT DISTINCT.

### storage.s3_multipart_uploads

Supabase Storage managed bucket/object infrastructure. Table s3 multipart uploads.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | TEXT | Variable | NOT NULL | Platform-managed id field. |
| in_progress_size | BIGINT | 8 bytes | NOT NULL | Platform-managed in progress size field. |
| upload_signature | TEXT | Variable | NOT NULL | Platform-managed upload signature field. |
| bucket_id (FK) | TEXT | Variable | NOT NULL | Storage bucket identifier. References storage.buckets.id. |
| key | TEXT | Variable | NOT NULL | Platform-managed key field. |
| version | TEXT | Variable | NOT NULL | Platform schema or object version. |
| owner_id | TEXT | Variable | NULL | Platform owner identifier; a foreign key only where explicitly declared. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| user_metadata | JSONB | Variable | NULL | Platform-managed user metadata field. |
| metadata | JSONB | Variable | NULL | Platform-managed metadata field. |

### storage.s3_multipart_uploads_parts

Supabase Storage managed bucket/object infrastructure. Table s3 multipart uploads parts.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| upload_id (FK) | TEXT | Variable | NOT NULL | Platform-managed upload id field. References storage.s3_multipart_uploads.id. |
| size | BIGINT | 8 bytes | NOT NULL | Platform-managed size field. |
| part_number | INTEGER | 4 bytes | NOT NULL | Platform-managed part number field. |
| bucket_id (FK) | TEXT | Variable | NOT NULL | Storage bucket identifier. References storage.buckets.id. |
| key | TEXT | Variable | NOT NULL | Platform-managed key field. |
| etag | TEXT | Variable | NOT NULL | Platform-managed etag field. |
| owner_id | TEXT | Variable | NULL | Platform owner identifier; a foreign key only where explicitly declared. |
| version | TEXT | Variable | NOT NULL | Platform schema or object version. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |

### storage.vector_indexes

Supabase Storage managed bucket/object infrastructure. Table vector indexes.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | TEXT | Variable | NOT NULL | Platform-managed id field. |
| name | TEXT | Variable | NOT NULL | Platform-managed name field. |
| bucket_id (FK) | TEXT | Variable | NOT NULL | Storage bucket identifier. References storage.buckets_vectors.id. |
| data_type | TEXT | Variable | NOT NULL | Platform-managed data type field. |
| dimension | INTEGER | 4 bytes | NOT NULL | Platform-managed dimension field. |
| distance_metric | TEXT | Variable | NOT NULL | Platform-managed distance metric field. |
| metadata_configuration | JSONB | Variable | NULL | Platform-managed metadata configuration field. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |

Unique index: CREATE UNIQUE INDEX vector_indexes_name_bucket_id_idx ON storage.vector_indexes USING btree (name, bucket_id).

## Supabase realtime tables

### realtime.messages

Supabase Realtime managed messaging/subscription infrastructure. Table messages.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| topic | TEXT | Variable | NOT NULL | Platform-managed topic field. |
| extension | TEXT | Variable | NOT NULL | Platform-managed extension field. |
| payload | JSONB | Variable | NULL | Platform message/event payload. |
| event | TEXT | Variable | NULL | Platform-managed event field. |
| private | BOOLEAN | 1 byte | NULL | Platform-managed private field. |
| updated_at | TIMESTAMP | 8 bytes | NOT NULL | Platform-managed updated at field. |
| inserted_at (PK) | TIMESTAMP | 8 bytes | NOT NULL | Platform-managed inserted at field. |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| binary_payload | BYTEA | Variable | NULL | Platform-managed binary payload field. |
| skip_broadcast | BOOLEAN | 1 byte | NOT NULL | Platform-managed skip broadcast field. |

Database check: CHECK (((payload IS NULL) OR (binary_payload IS NULL))) NOT VALID.

Composite primary key: id, inserted_at.

### realtime.schema_migrations

Supabase Realtime managed messaging/subscription infrastructure. Table schema migrations.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| version (PK) | BIGINT | 8 bytes | NOT NULL | Platform schema or object version. |
| inserted_at | TIMESTAMP(0) | 8 bytes | NULL | Platform-managed inserted at field. |

### realtime.subscription

Supabase Realtime managed messaging/subscription infrastructure. Table subscription.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | BIGINT | 8 bytes | NOT NULL | Platform-managed id field. Database identity-generated. |
| subscription_id | UUID | 16 bytes | NOT NULL | Platform-managed subscription id field. |
| entity | REGCLASS | 4 bytes | NOT NULL | Platform-managed entity field. |
| filters | realtime.user_defined_filter[] | Variable | NOT NULL | Platform subscription filters. |
| claims | JSONB | Variable | NOT NULL | Platform-managed claims field. |
| claims_role | REGROLE | 4 bytes | NOT NULL | Platform-managed claims role field. Database-generated column. |
| created_at | TIMESTAMP | 8 bytes | NOT NULL | Platform-managed created at field. |
| action_filter | TEXT | Variable | NULL | Platform-managed action filter field. |
| selected_columns | text[] | Variable | NULL | Platform-managed selected columns field. |

Database check: CHECK ((action_filter = ANY (ARRAY['*'::text, 'INSERT'::text, 'UPDATE'::text, 'DELETE'::text]))).

Unique index: CREATE UNIQUE INDEX subscription_subscription_id_entity_filters_action_filter_selec ON realtime.subscription USING btree (subscription_id, entity, filters, action_filter, COALESCE(selected_columns, '{}'::text[])).

## Supabase vault tables

### vault.secrets

Supabase Vault managed encrypted-secret infrastructure. Table secrets.

| Column Name | Data Type | Field Size | Null | Description |
| --- | --- | --- | --- | --- |
| id (PK) | UUID | 16 bytes | NOT NULL | Platform-managed id field. |
| name | TEXT | Variable | NULL | Platform-managed name field. |
| description | TEXT | Variable | NOT NULL | Platform-managed description field. |
| secret | TEXT | Variable | NOT NULL | Platform-managed secret/ciphertext field; no values were read for this document. |
| key_id | UUID | 16 bytes | NULL | Platform-managed key id field. |
| nonce | BYTEA | Variable | NULL | Platform nonce value. |
| created_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed created at field. |
| updated_at | TIMESTAMPTZ | 8 bytes | NOT NULL | Platform-managed updated at field. |

Unique index: CREATE UNIQUE INDEX secrets_name_idx ON vault.secrets USING btree (name) WHERE (name IS NOT NULL).

## Views and exclusions

Views are excluded from physical table counts: vault.decrypted_secrets. No view or application data was read.
