-- Poznámka k nahlášení max. 500 znaků i v databázi, jako komentář hodnocení (review #545, #313).
-- Existující řádky limit nepřekročí: POST /api/reports poznámku delší než 500 znaků odmítne.
-- AlterTable
ALTER TABLE "report" ALTER COLUMN "comment" SET DATA TYPE VARCHAR(500);
