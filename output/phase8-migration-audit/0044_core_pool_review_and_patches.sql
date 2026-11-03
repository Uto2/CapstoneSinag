BEGIN;
--
-- Add field content_fingerprints to contentpackrelease
--
ALTER TABLE "sinag_core_contentpackrelease" ADD COLUMN "content_fingerprints" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "sinag_core_contentpackrelease" ALTER COLUMN "content_fingerprints" DROP DEFAULT;
--
-- Add field patch to contentpackrelease
--
ALTER TABLE "sinag_core_contentpackrelease" ADD COLUMN "patch" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "sinag_core_contentpackrelease" ALTER COLUMN "patch" DROP DEFAULT;
--
-- Add field reviewed_at to contentpackrelease
--
ALTER TABLE "sinag_core_contentpackrelease" ADD COLUMN "reviewed_at" timestamp with time zone NULL;
--
-- Add field reviewed_by to contentpackrelease
--
ALTER TABLE "sinag_core_contentpackrelease" ADD COLUMN "reviewed_by_id" uuid NULL CONSTRAINT "sinag_core_contentpa_reviewed_by_id_edb757cb_fk_USERS_Use" REFERENCES "USERS"("User_ID") DEFERRABLE INITIALLY DEFERRED; SET CONSTRAINTS "sinag_core_contentpa_reviewed_by_id_edb757cb_fk_USERS_Use" IMMEDIATE;
CREATE INDEX "sinag_core_contentpackrelease_reviewed_by_id_edb757cb" ON "sinag_core_contentpackrelease" ("reviewed_by_id");
COMMIT;
