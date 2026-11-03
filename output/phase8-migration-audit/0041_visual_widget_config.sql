BEGIN;
--
-- Add field visual_widget_config to problem
--
ALTER TABLE "PROBLEMS" ADD COLUMN "visual_widget_config" jsonb DEFAULT '{}'::jsonb NOT NULL;
ALTER TABLE "PROBLEMS" ALTER COLUMN "visual_widget_config" DROP DEFAULT;
--
-- Add field widget_schema_version to problem
--
ALTER TABLE "PROBLEMS" ADD COLUMN "widget_schema_version" smallint DEFAULT 0 NOT NULL CHECK ("widget_schema_version" >= 0);
ALTER TABLE "PROBLEMS" ALTER COLUMN "widget_schema_version" DROP DEFAULT;
COMMIT;
