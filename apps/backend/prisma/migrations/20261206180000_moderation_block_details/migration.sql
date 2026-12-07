-- #71: the kind of a block's reason and the interventions a block caused
CREATE TYPE "moderation_reason_kind" AS ENUM ('spam', 'dangerous', 'repeated', 'other');

ALTER TABLE "moderation_action" ADD COLUMN "reasonKind" "moderation_reason_kind",
ADD COLUMN "parentId" TEXT;

CREATE INDEX "moderation_action_parentId_idx" ON "moderation_action"("parentId");

ALTER TABLE "moderation_action" ADD CONSTRAINT "moderation_action_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "moderation_action"("id") ON DELETE SET NULL ON UPDATE CASCADE;
