-- „Najdi parťáka“ visible by default, off only by choice (PO 29. 11.).
-- New accounts: the column's default.
ALTER TABLE "user" ALTER COLUMN "partnerDiscoverable" SET DEFAULT true;

-- Existing accounts. Until now the default was false and nothing recorded a choice, so a
-- false is either „never chose“ or „turned it on, then off again“. Only the deck shows the
-- second: „Teď ne“ is possible only while visible (who is hidden sees nobody), so a
-- partner_skip row of theirs proves they were on and then turned it off. They stay off;
-- every other false becomes visible, as a new account would be. True stays true.
UPDATE "user" AS u
SET "partnerDiscoverable" = true
WHERE u."partnerDiscoverable" = false
  AND NOT EXISTS (
    SELECT 1 FROM "partner_skip" AS s WHERE s."skipperId" = u."id"
  );
