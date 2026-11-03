BEGIN;
--
-- Add field answer_payload to interaction
--
ALTER TABLE "INTERACTIONS" ADD COLUMN "answer_payload" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "INTERACTIONS" ALTER COLUMN "answer_payload" DROP DEFAULT;
--
-- Add field client_provisional to interaction
--
ALTER TABLE "INTERACTIONS" ADD COLUMN "client_provisional" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "INTERACTIONS" ALTER COLUMN "client_provisional" DROP DEFAULT;
--
-- Add field difficulty_tier to interaction
--
ALTER TABLE "INTERACTIONS" ADD COLUMN "difficulty_tier" varchar(8) DEFAULT '' NOT NULL;
ALTER TABLE "INTERACTIONS" ALTER COLUMN "difficulty_tier" DROP DEFAULT;
--
-- Add field micro_skill to interaction
--
ALTER TABLE "INTERACTIONS" ADD COLUMN "micro_skill_id" uuid NULL CONSTRAINT "INTERACTIONS_micro_skill_id_3278c275_fk_sinag_cor" REFERENCES "sinag_core_microskill"("id") DEFERRABLE INITIALLY DEFERRED; SET CONSTRAINTS "INTERACTIONS_micro_skill_id_3278c275_fk_sinag_cor" IMMEDIATE;
--
-- Add field scaffold_depth to interaction
--
ALTER TABLE "INTERACTIONS" ADD COLUMN "scaffold_depth" smallint DEFAULT 0 NOT NULL CHECK ("scaffold_depth" >= 0);
ALTER TABLE "INTERACTIONS" ALTER COLUMN "scaffold_depth" DROP DEFAULT;
CREATE INDEX "INTERACTIONS_micro_skill_id_3278c275" ON "INTERACTIONS" ("micro_skill_id");
COMMIT;
