BEGIN;
--
-- Create model SchoolApplication
--
CREATE TABLE "sinag_core_schoolapplication" ("id" varchar(64) NOT NULL PRIMARY KEY, "school_name" varchar(150) NOT NULL, "school_code" varchar(10) NOT NULL, "region" varchar(100) NOT NULL, "division" varchar(150) NOT NULL, "contact_first_name" varchar(150) NOT NULL, "contact_last_name" varchar(150) NOT NULL, "contact_name" varchar(301) NOT NULL, "contact_role" varchar(80) NOT NULL, "email" varchar(254) NOT NULL UNIQUE, "location_requires_review" boolean NOT NULL, "status" varchar(24) NOT NULL, "created_at" timestamp with time zone NOT NULL, "legacy_data" jsonb NOT NULL);
--
-- Add field approved_details to admininvitation
--
ALTER TABLE "sinag_core_admininvitation" ADD COLUMN "approved_details" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "sinag_core_admininvitation" ALTER COLUMN "approved_details" DROP DEFAULT;
--
-- Add field division to school
--
ALTER TABLE "SCHOOLS" ADD COLUMN "division" varchar(150) DEFAULT '' NOT NULL;
ALTER TABLE "SCHOOLS" ALTER COLUMN "division" DROP DEFAULT;
--
-- Add field application to admininvitation
--
ALTER TABLE "sinag_core_admininvitation" ADD COLUMN "application_id" varchar(64) NULL CONSTRAINT "sinag_core_admininvi_application_id_fc6178ab_fk_sinag_cor" REFERENCES "sinag_core_schoolapplication"("id") DEFERRABLE INITIALLY DEFERRED; SET CONSTRAINTS "sinag_core_admininvi_application_id_fc6178ab_fk_sinag_cor" IMMEDIATE;
CREATE INDEX "sinag_core_schoolapplication_id_26a08537_like" ON "sinag_core_schoolapplication" ("id" varchar_pattern_ops);
CREATE INDEX "sinag_core_schoolapplication_email_a1e164cc_like" ON "sinag_core_schoolapplication" ("email" varchar_pattern_ops);
CREATE INDEX "sinag_core_admininvitation_application_id_fc6178ab" ON "sinag_core_admininvitation" ("application_id");
CREATE INDEX "sinag_core_admininvitation_application_id_fc6178ab_like" ON "sinag_core_admininvitation" ("application_id" varchar_pattern_ops);
COMMIT;
