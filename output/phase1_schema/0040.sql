BEGIN;
--
-- Add field micro_skill to remediationplan
--
ALTER TABLE "sinag_core_remediationplan" ADD COLUMN "micro_skill_id" uuid NULL CONSTRAINT "sinag_core_remediati_micro_skill_id_b1a9f0d0_fk_sinag_cor" REFERENCES "sinag_core_microskill"("id") DEFERRABLE INITIALLY DEFERRED; SET CONSTRAINTS "sinag_core_remediati_micro_skill_id_b1a9f0d0_fk_sinag_cor" IMMEDIATE;
--
-- Add field origin to remediationplan
--
ALTER TABLE "sinag_core_remediationplan" ADD COLUMN "origin" varchar(24) DEFAULT 'assessment_review' NOT NULL;
ALTER TABLE "sinag_core_remediationplan" ALTER COLUMN "origin" DROP DEFAULT;
--
-- Create model StruggleEvent
--
CREATE TABLE "sinag_core_struggleevent" ("id" uuid NOT NULL PRIMARY KEY, "event_id" uuid NULL UNIQUE, "trigger" varchar(24) NOT NULL, "evidence" jsonb NOT NULL, "source" varchar(16) NOT NULL, "status" varchar(16) NOT NULL, "occurred_at" timestamp with time zone NOT NULL, "created_at" timestamp with time zone NOT NULL, "resolved_at" timestamp with time zone NULL, "attempt_id" uuid NULL, "class_ref_id" uuid NOT NULL, "micro_skill_id" uuid NOT NULL, "remediation_plan_id" uuid NULL UNIQUE, "resolved_by_id" uuid NULL, "skill_id" uuid NOT NULL, "student_id" uuid NOT NULL);
--
-- Create model AIDraftJob
--
CREATE TABLE "sinag_core_aidraftjob" ("id" uuid NOT NULL PRIMARY KEY, "kind" varchar(32) NOT NULL, "payload" jsonb NOT NULL, "status" varchar(16) NOT NULL, "attempts" smallint NOT NULL CHECK ("attempts" >= 0), "run_after" timestamp with time zone NOT NULL, "last_error" varchar(200) NOT NULL, "locked_until" timestamp with time zone NULL, "requested_by_id" uuid NULL, "struggle_event_id" uuid NULL);
--
-- Create index struggle_class_status_idx on field(s) class_ref, status, -created_at of model struggleevent
--
CREATE INDEX "struggle_class_status_idx" ON "sinag_core_struggleevent" ("class_ref_id", "status", "created_at" DESC);
--
-- Create constraint unique_active_student_struggle on model struggleevent
--
CREATE UNIQUE INDEX "unique_active_student_struggle" ON "sinag_core_struggleevent" ("student_id", "micro_skill_id") WHERE "status" IN ('open', 'seen', 'drafting', 'in_review', 'released');
--
-- Create constraint ai_job_attempts_limit on model aidraftjob
--
ALTER TABLE "sinag_core_aidraftjob" ADD CONSTRAINT "ai_job_attempts_limit" CHECK ("attempts" <= 3);
CREATE INDEX "sinag_core_remediationplan_micro_skill_id_b1a9f0d0" ON "sinag_core_remediationplan" ("micro_skill_id");
ALTER TABLE "sinag_core_struggleevent" ADD CONSTRAINT "sinag_core_strugglee_attempt_id_2585991f_fk_sinag_cor" FOREIGN KEY ("attempt_id") REFERENCES "sinag_core_questattempt" ("id") DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "sinag_core_struggleevent" ADD CONSTRAINT "sinag_core_strugglee_class_ref_id_a74b395f_fk_CLASSES_C" FOREIGN KEY ("class_ref_id") REFERENCES "CLASSES" ("Class_ID") DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "sinag_core_struggleevent" ADD CONSTRAINT "sinag_core_strugglee_micro_skill_id_23acfe56_fk_sinag_cor" FOREIGN KEY ("micro_skill_id") REFERENCES "sinag_core_microskill" ("id") DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "sinag_core_struggleevent" ADD CONSTRAINT "sinag_core_strugglee_remediation_plan_id_71801413_fk_sinag_cor" FOREIGN KEY ("remediation_plan_id") REFERENCES "sinag_core_remediationplan" ("id") DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "sinag_core_struggleevent" ADD CONSTRAINT "sinag_core_strugglee_resolved_by_id_86396369_fk_USERS_Use" FOREIGN KEY ("resolved_by_id") REFERENCES "USERS" ("User_ID") DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "sinag_core_struggleevent" ADD CONSTRAINT "sinag_core_struggleevent_skill_id_f7d5cad8_fk_SKILLS_Skill_ID" FOREIGN KEY ("skill_id") REFERENCES "SKILLS" ("Skill_ID") DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "sinag_core_struggleevent" ADD CONSTRAINT "sinag_core_struggleevent_student_id_41bdffdc_fk_USERS_User_ID" FOREIGN KEY ("student_id") REFERENCES "USERS" ("User_ID") DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX "sinag_core_struggleevent_attempt_id_2585991f" ON "sinag_core_struggleevent" ("attempt_id");
CREATE INDEX "sinag_core_struggleevent_class_ref_id_a74b395f" ON "sinag_core_struggleevent" ("class_ref_id");
CREATE INDEX "sinag_core_struggleevent_micro_skill_id_23acfe56" ON "sinag_core_struggleevent" ("micro_skill_id");
CREATE INDEX "sinag_core_struggleevent_resolved_by_id_86396369" ON "sinag_core_struggleevent" ("resolved_by_id");
CREATE INDEX "sinag_core_struggleevent_skill_id_f7d5cad8" ON "sinag_core_struggleevent" ("skill_id");
CREATE INDEX "sinag_core_struggleevent_student_id_41bdffdc" ON "sinag_core_struggleevent" ("student_id");
ALTER TABLE "sinag_core_aidraftjob" ADD CONSTRAINT "sinag_core_aidraftjob_requested_by_id_52fe6412_fk_USERS_User_ID" FOREIGN KEY ("requested_by_id") REFERENCES "USERS" ("User_ID") DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE "sinag_core_aidraftjob" ADD CONSTRAINT "sinag_core_aidraftjo_struggle_event_id_5b80309e_fk_sinag_cor" FOREIGN KEY ("struggle_event_id") REFERENCES "sinag_core_struggleevent" ("id") DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX "sinag_core_aidraftjob_requested_by_id_52fe6412" ON "sinag_core_aidraftjob" ("requested_by_id");
CREATE INDEX "sinag_core_aidraftjob_struggle_event_id_5b80309e" ON "sinag_core_aidraftjob" ("struggle_event_id");
COMMIT;
