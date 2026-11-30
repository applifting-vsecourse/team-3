-- AlterEnum
ALTER TYPE "report_reason" ADD VALUE 'dangerous';

-- DropIndex
DROP INDEX "report_reporterId_idx";

-- CreateIndex
CREATE INDEX "report_reporterId_targetType_targetId_idx" ON "report"("reporterId", "targetType", "targetId");
