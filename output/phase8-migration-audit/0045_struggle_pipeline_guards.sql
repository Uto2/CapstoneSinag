BEGIN;
--
-- Remove constraint unique_attempt_skill_remediation from model remediationplan
--
ALTER TABLE "sinag_core_remediationplan" DROP CONSTRAINT "unique_attempt_skill_remediation";
--
-- Alter field status on lessonreviewqueue
--
-- (no-op)
--
-- Create constraint unique_struggle_draft_job on model aidraftjob
--
ALTER TABLE "sinag_core_aidraftjob" ADD CONSTRAINT "unique_struggle_draft_job" UNIQUE ("struggle_event_id", "kind");
--
-- Create constraint unique_attempt_skill_remediation on model remediationplan
--
CREATE UNIQUE INDEX "unique_attempt_skill_remediation" ON "sinag_core_remediationplan" ("source_attempt_id", "skill_id") WHERE "micro_skill_id" IS NULL;
--
-- Create constraint unique_attempt_micro_remediation on model remediationplan
--
CREATE UNIQUE INDEX "unique_attempt_micro_remediation" ON "sinag_core_remediationplan" ("source_attempt_id", "micro_skill_id") WHERE "micro_skill_id" IS NOT NULL;
COMMIT;
