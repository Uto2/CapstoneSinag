BEGIN;
--
-- Add field revoked_at to problem
--
ALTER TABLE "PROBLEMS" ADD COLUMN "revoked_at" timestamp with time zone NULL;
--
-- Add field revoked_reason to problem
--
ALTER TABLE "PROBLEMS" ADD COLUMN "revoked_reason" varchar(200) DEFAULT '' NOT NULL;
ALTER TABLE "PROBLEMS" ALTER COLUMN "revoked_reason" DROP DEFAULT;
--
-- Add field client_started_at to questattempt
--
ALTER TABLE "sinag_core_questattempt" ADD COLUMN "client_started_at" timestamp with time zone NULL;
--
-- Add field origin to questattempt
--
ALTER TABLE "sinag_core_questattempt" ADD COLUMN "origin" varchar(16) DEFAULT 'online_started' NOT NULL;
ALTER TABLE "sinag_core_questattempt" ALTER COLUMN "origin" DROP DEFAULT;
--
-- Add field content_origin to questline
--
ALTER TABLE "QUEST_LINES" ADD COLUMN "content_origin" varchar(16) DEFAULT 'teacher' NOT NULL;
ALTER TABLE "QUEST_LINES" ALTER COLUMN "content_origin" DROP DEFAULT;
--
-- Create model ContentPackRelease
--
CREATE TABLE "sinag_core_contentpackrelease" ("id" uuid NOT NULL PRIMARY KEY, "version" integer NOT NULL UNIQUE CHECK ("version" >= 0), "channel" varchar(16) NOT NULL, "manifest_sha256" varchar(64) NOT NULL, "file_hashes" jsonb NOT NULL, "problem_ids" jsonb NOT NULL, "status" varchar(12) NOT NULL, "min_app_version" varchar(20) NOT NULL, "kdf_params" jsonb NOT NULL, "built_at" timestamp with time zone NOT NULL, "built_by_id" uuid NULL);
--
-- Add field core_pool_release to questattempt
--
ALTER TABLE "sinag_core_questattempt" ADD COLUMN "core_pool_release_id" uuid NULL CONSTRAINT "sinag_core_questatte_core_pool_release_id_41e3fe03_fk_sinag_cor" REFERENCES "sinag_core_contentpackrelease"("id") DEFERRABLE INITIALLY DEFERRED; SET CONSTRAINTS "sinag_core_questatte_core_pool_release_id_41e3fe03_fk_sinag_cor" IMMEDIATE;
ALTER TABLE "sinag_core_contentpackrelease" ADD CONSTRAINT "sinag_core_contentpa_built_by_id_f44e35a2_fk_USERS_Use" FOREIGN KEY ("built_by_id") REFERENCES "USERS" ("User_ID") DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX "sinag_core_contentpackrelease_built_by_id_f44e35a2" ON "sinag_core_contentpackrelease" ("built_by_id");
CREATE INDEX "sinag_core_questattempt_core_pool_release_id_41e3fe03" ON "sinag_core_questattempt" ("core_pool_release_id");
COMMIT;
