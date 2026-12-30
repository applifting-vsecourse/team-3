-- Měsíc v kostce: upozornění 1. den v měsíci a vlastní vypínač e-mailu.

-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'month_recap';

-- AlterTable
ALTER TABLE "user" ADD COLUMN "emailRecap" BOOLEAN NOT NULL DEFAULT true;
