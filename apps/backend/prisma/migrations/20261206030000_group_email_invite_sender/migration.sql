-- Kdo osobní pozvánku do skupiny poslal (QA-A024): denní limit na odesílatele napříč skupinami.
ALTER TABLE "group_email_invite" ADD COLUMN "createdById" TEXT;

CREATE INDEX "group_email_invite_createdById_createdAt_idx" ON "group_email_invite"("createdById", "createdAt");

ALTER TABLE "group_email_invite" ADD CONSTRAINT "group_email_invite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
