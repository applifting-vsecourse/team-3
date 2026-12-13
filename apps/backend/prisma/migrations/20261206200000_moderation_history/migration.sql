-- AlterEnum
ALTER TYPE "moderation_action_type" ADD VALUE 'dismiss_reports';

-- AlterTable
ALTER TABLE "moderation_action" ADD COLUMN "reportCount" INTEGER NOT NULL DEFAULT 0;
