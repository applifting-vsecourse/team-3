-- #352: skupina může mít víc odkazů s pozvánkou vedle sebe, každý s tím, kdo ho vytvořil (tým 5. 12.)
-- Dosavadní odkaz (jeden na skupinu) dostane id podle skupiny, nic se neztratí.
ALTER TABLE "group_invite" ADD COLUMN "id" TEXT;
UPDATE "group_invite" SET "id" = "groupId";
ALTER TABLE "group_invite" ALTER COLUMN "id" SET NOT NULL;

-- AlterTable
ALTER TABLE "group_invite" DROP CONSTRAINT "group_invite_pkey",
ADD COLUMN     "createdById" TEXT,
ALTER COLUMN "maxUses" DROP DEFAULT,
ADD CONSTRAINT "group_invite_pkey" PRIMARY KEY ("id");

-- CreateIndex
CREATE INDEX "group_invite_groupId_expiresAt_idx" ON "group_invite"("groupId", "expiresAt");

-- AddForeignKey
ALTER TABLE "group_invite" ADD CONSTRAINT "group_invite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
