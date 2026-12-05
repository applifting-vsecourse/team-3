-- #352: odkaz s limitem počtu lidí, osobní jednorázové pozvánky e-mailem (místo záznamu kvůli limitu)
-- a u člena, přes jakou pozvánku přišel
-- CreateEnum
CREATE TYPE "group_invite_kind" AS ENUM ('link', 'email');

-- DropForeignKey
ALTER TABLE "group_invite_email" DROP CONSTRAINT "group_invite_email_groupId_fkey";

-- AlterTable
ALTER TABLE "group_member" ADD COLUMN     "joinedVia" "group_invite_kind";

-- AlterTable
ALTER TABLE "group_invite" ADD COLUMN     "maxUses" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "useCount" INTEGER NOT NULL DEFAULT 0;

-- DropTable
DROP TABLE "group_invite_email";

-- CreateTable
CREATE TABLE "group_email_invite" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_email_invite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "group_email_invite_code_key" ON "group_email_invite"("code");

-- CreateIndex
CREATE INDEX "group_email_invite_groupId_createdAt_idx" ON "group_email_invite"("groupId", "createdAt");

-- AddForeignKey
ALTER TABLE "group_email_invite" ADD CONSTRAINT "group_email_invite_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

