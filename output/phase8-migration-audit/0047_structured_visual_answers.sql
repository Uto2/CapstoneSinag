BEGIN;
--
-- Alter field normalized_answer on interaction
--
ALTER TABLE "INTERACTIONS" ALTER COLUMN "normalized_answer" TYPE varchar(8192);
COMMIT;
