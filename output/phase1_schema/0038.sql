BEGIN;
--
-- Add field adaptive_engine_enabled to class
--
ALTER TABLE "CLASSES" ADD COLUMN "adaptive_engine_enabled" boolean DEFAULT false NOT NULL;
ALTER TABLE "CLASSES" ALTER COLUMN "adaptive_engine_enabled" DROP DEFAULT;
--
-- Add field struggle_alerts_enabled to class
--
ALTER TABLE "CLASSES" ADD COLUMN "struggle_alerts_enabled" boolean DEFAULT true NOT NULL;
ALTER TABLE "CLASSES" ALTER COLUMN "struggle_alerts_enabled" DROP DEFAULT;
--
-- Add field adaptive_state to questattempt
--
ALTER TABLE "sinag_core_questattempt" ADD COLUMN "adaptive_state" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "sinag_core_questattempt" ALTER COLUMN "adaptive_state" DROP DEFAULT;
--
-- Add field served_step_ids to questattempt
--
ALTER TABLE "sinag_core_questattempt" ADD COLUMN "served_step_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "sinag_core_questattempt" ALTER COLUMN "served_step_ids" DROP DEFAULT;
--
-- Add field terminal_reason to questattempt
--
ALTER TABLE "sinag_core_questattempt" ADD COLUMN "terminal_reason" varchar(24) DEFAULT '' NOT NULL;
ALTER TABLE "sinag_core_questattempt" ALTER COLUMN "terminal_reason" DROP DEFAULT;
--
-- Add field adaptive_config to questline
--
ALTER TABLE "QUEST_LINES" ADD COLUMN "adaptive_config" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "QUEST_LINES" ALTER COLUMN "adaptive_config" DROP DEFAULT;
--
-- Add field delivery_mode to questline
--
ALTER TABLE "QUEST_LINES" ADD COLUMN "delivery_mode" varchar(10) DEFAULT 'fixed' NOT NULL;
ALTER TABLE "QUEST_LINES" ALTER COLUMN "delivery_mode" DROP DEFAULT;
--
-- Add field current_tier to usermastery
--
ALTER TABLE "USER_MASTERY" ADD COLUMN "current_tier" varchar(8) DEFAULT 'easy' NOT NULL;
ALTER TABLE "USER_MASTERY" ALTER COLUMN "current_tier" DROP DEFAULT;
--
-- Add field fast_tracked_at to usermastery
--
ALTER TABLE "USER_MASTERY" ADD COLUMN "fast_tracked_at" timestamp with time zone NULL;
--
-- Add field mastered_at to usermastery
--
ALTER TABLE "USER_MASTERY" ADD COLUMN "mastered_at" timestamp with time zone NULL;
--
-- Add field model_version to usermastery
--
ALTER TABLE "USER_MASTERY" ADD COLUMN "model_version" varchar(40) DEFAULT '' NOT NULL;
ALTER TABLE "USER_MASTERY" ALTER COLUMN "model_version" DROP DEFAULT;
--
-- Create model UserMicroSkillMastery
--
CREATE TABLE "sinag_core_usermicroskillmastery" ("id" uuid NOT NULL PRIMARY KEY, "p_l" double precision NOT NULL, "observations" integer NOT NULL CHECK ("observations" >= 0), "consecutive_errors" smallint NOT NULL CHECK ("consecutive_errors" >= 0), "recent" jsonb NOT NULL, "updated_at" timestamp with time zone NOT NULL, "micro_skill_id" uuid NOT NULL, "user_id" uuid NOT NULL, CONSTRAINT "unique_user_micro_mastery" UNIQUE ("user_id", "micro_skill_id"), CONSTRAINT "micro_mastery_probability" CHECK (("p_l" >= 0.0 AND "p_l" <= 1.0)));
ALTER TABLE "sinag_core_usermicroskillmastery" ADD CONSTRAINT "sinag_core_usermicro_micro_skill_id_38b4ba70_fk_sinag_cor" FOREIGN KEY ("micro_skill_id") REFERENCES "sinag_core_microskill" ("id") DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "sinag_core_usermicroskillmastery" ADD CONSTRAINT "sinag_core_usermicro_user_id_22e631f0_fk_USERS_Use" FOREIGN KEY ("user_id") REFERENCES "USERS" ("User_ID") DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX "sinag_core_usermicroskillmastery_micro_skill_id_38b4ba70" ON "sinag_core_usermicroskillmastery" ("micro_skill_id");
CREATE INDEX "sinag_core_usermicroskillmastery_user_id_22e631f0" ON "sinag_core_usermicroskillmastery" ("user_id");
COMMIT;
