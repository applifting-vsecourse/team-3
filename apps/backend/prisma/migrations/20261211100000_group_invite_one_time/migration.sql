-- #742 Pozvánka do skupiny: jednorázová, 7 dní, bez nastavování a seznamů (PO 6.–7. 12.).
-- Odkaz i pozvánka e-mailem jsou jedna tabulka `group_invite` s druhem; adresa pozvaného se
-- neukládá, takže `group_email_invite` mizí. Pozvánky podle #352 (víc lidí, osobní) tím neplatí.

-- DropForeignKey
ALTER TABLE "group_email_invite" DROP CONSTRAINT "group_email_invite_createdById_fkey";

-- DropForeignKey
ALTER TABLE "group_email_invite" DROP CONSTRAINT "group_email_invite_groupId_fkey";

-- DropTable
DROP TABLE "group_email_invite";

-- the old links allowed many people; none of them carries over
DELETE FROM "group_invite";

-- AlterTable
ALTER TABLE "group_invite" DROP COLUMN "maxUses",
DROP COLUMN "useCount",
ADD COLUMN     "kind" "group_invite_kind" NOT NULL,
ADD COLUMN     "usedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "group_invite_groupId_createdAt_idx" ON "group_invite"("groupId", "createdAt");

-- CreateIndex
CREATE INDEX "group_invite_createdById_createdAt_idx" ON "group_invite"("createdById", "createdAt");
