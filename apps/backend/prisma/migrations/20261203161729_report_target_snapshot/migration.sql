-- Nahlášené hodnocení tak, jak bylo v okamžiku nahlášení (#67): autor ho může 14 dní upravovat
-- AlterTable
ALTER TABLE "report" ADD COLUMN "targetSnapshot" JSONB;
