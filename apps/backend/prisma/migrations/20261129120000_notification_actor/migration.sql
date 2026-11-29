-- Who the upozornění is about (B-080): a request or a sign-up names that person
-- in its text, so deleting the account deletes these rows by this id
ALTER TABLE "notification" ADD COLUMN "actorId" TEXT;

-- CreateIndex
CREATE INDEX "notification_actorId_idx" ON "notification"("actorId");
