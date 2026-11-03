BEGIN;
--
-- Create model MicroSkill
--
CREATE TABLE "sinag_core_microskill" ("id" uuid NOT NULL PRIMARY KEY, "code" varchar(96) NOT NULL UNIQUE, "name" varchar(160) NOT NULL, "description" text NOT NULL, "deped_code" varchar(50) NULL, "sort_order" smallint NOT NULL CHECK ("sort_order" >= 0), "is_active" boolean NOT NULL);
--
-- Add field difficulty_tier to problem
--
ALTER TABLE "PROBLEMS" ADD COLUMN "difficulty_tier" varchar(8) DEFAULT 'medium' NOT NULL;
ALTER TABLE "PROBLEMS" ALTER COLUMN "difficulty_tier" DROP DEFAULT;
--
-- Add field family_id to problem
--
ALTER TABLE "PROBLEMS" ADD COLUMN "family_id" varchar(64) DEFAULT '' NOT NULL;
ALTER TABLE "PROBLEMS" ALTER COLUMN "family_id" DROP DEFAULT;
--
-- Add field answer_spec to scaffoldedstep
--
ALTER TABLE "SCAFFOLDED_STEPS" ADD COLUMN "answer_spec" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "SCAFFOLDED_STEPS" ALTER COLUMN "answer_spec" DROP DEFAULT;
--
-- Add field presentation to scaffoldedstep
--
ALTER TABLE "SCAFFOLDED_STEPS" ADD COLUMN "presentation" varchar(10) DEFAULT 'direct' NOT NULL;
ALTER TABLE "SCAFFOLDED_STEPS" ALTER COLUMN "presentation" DROP DEFAULT;
--
-- Create index problem_quest_tier_idx on field(s) quest, difficulty_tier of model problem
--
CREATE INDEX "problem_quest_tier_idx" ON "PROBLEMS" ("Problem_QuesId", "difficulty_tier");
--
-- Create constraint problem_valid_tier on model problem
--
ALTER TABLE "PROBLEMS" ADD CONSTRAINT "problem_valid_tier" CHECK ("difficulty_tier" IN ('easy', 'medium', 'hard'));
--
-- Add field skill to microskill
--
ALTER TABLE "sinag_core_microskill" ADD COLUMN "skill_id" uuid NOT NULL CONSTRAINT "sinag_core_microskill_skill_id_df6d65d8_fk_SKILLS_Skill_ID" REFERENCES "SKILLS"("Skill_ID") DEFERRABLE INITIALLY DEFERRED; SET CONSTRAINTS "sinag_core_microskill_skill_id_df6d65d8_fk_SKILLS_Skill_ID" IMMEDIATE;
--
-- Add field micro_skill to scaffoldedstep
--
ALTER TABLE "SCAFFOLDED_STEPS" ADD COLUMN "micro_skill_id" uuid NULL CONSTRAINT "SCAFFOLDED_STEPS_micro_skill_id_b9ca7aef_fk_sinag_cor" REFERENCES "sinag_core_microskill"("id") DEFERRABLE INITIALLY DEFERRED; SET CONSTRAINTS "SCAFFOLDED_STEPS_micro_skill_id_b9ca7aef_fk_sinag_cor" IMMEDIATE;
--
-- Create index micro_skill_sort_idx on field(s) skill, sort_order of model microskill
--
CREATE INDEX "micro_skill_sort_idx" ON "sinag_core_microskill" ("skill_id", "sort_order");
--
-- Create constraint micro_skill_code_format on model microskill
--
ALTER TABLE "sinag_core_microskill" ADD CONSTRAINT "micro_skill_code_format" CHECK ("code"::text ~ '^g(7|8|9|10)_t[1-3]_[a-z0-9]+(_[a-z0-9]+)+$');
CREATE INDEX "sinag_core_microskill_code_0a5e96de_like" ON "sinag_core_microskill" ("code" varchar_pattern_ops);
CREATE INDEX "PROBLEMS_family_id_893cf106" ON "PROBLEMS" ("family_id");
CREATE INDEX "PROBLEMS_family_id_893cf106_like" ON "PROBLEMS" ("family_id" varchar_pattern_ops);
CREATE INDEX "sinag_core_microskill_skill_id_df6d65d8" ON "sinag_core_microskill" ("skill_id");
CREATE INDEX "SCAFFOLDED_STEPS_micro_skill_id_b9ca7aef" ON "SCAFFOLDED_STEPS" ("micro_skill_id");
COMMIT;
