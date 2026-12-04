-- Přezdívka a celé jméno (#346). Stávající `name` se rozdělí: první slovo je
-- jméno, zbytek příjmení. Přezdívka je jméno a iniciála příjmení („Petra N.“),
-- bez příjmení jen jméno. Nové účty je dostanou z registrace nebo z Googlu.
ALTER TABLE "user" ADD COLUMN "firstName" VARCHAR(60);
ALTER TABLE "user" ADD COLUMN "lastName" VARCHAR(60);
ALTER TABLE "user" ADD COLUMN "nickname" VARCHAR(30);

UPDATE "user"
SET "firstName" = left(split_part(btrim("name"), ' ', 1), 60),
    "lastName" = left(btrim(substr(btrim("name"), length(split_part(btrim("name"), ' ', 1)) + 1)), 60);

-- Náhradní jméno účtu z Googlu (#154) se nedělí
UPDATE "user" SET "firstName" = 'Bez jména', "lastName" = '' WHERE btrim("name") = 'Bez jména';

-- Účet smazaný před migrací (#64) se nedělí („Smazaný U.“): dostane totéž co
-- anonymizedAccount, přezdívka pak vyjde „Smazaný uživatel“
UPDATE "user" SET "firstName" = 'Smazaný uživatel', "lastName" = '' WHERE "deletedAt" IS NOT NULL;

UPDATE "user"
SET "nickname" = left(
  CASE
    WHEN "lastName" = '' THEN "firstName"
    -- the first letter, not a leading apostrophe or hyphen („'t Hooft“ → „T.“, „-Nová“ → „N.“)
    WHEN substring(normalize("lastName", NFC) from '[[:alpha:]]') IS NULL THEN "firstName"
    ELSE "firstName" || ' ' || upper(substring(normalize("lastName", NFC) from '[[:alpha:]]')) || '.'
  END,
  30
);

ALTER TABLE "user" ALTER COLUMN "firstName" SET NOT NULL;
ALTER TABLE "user" ALTER COLUMN "lastName" SET NOT NULL;
ALTER TABLE "user" ALTER COLUMN "nickname" SET NOT NULL;
