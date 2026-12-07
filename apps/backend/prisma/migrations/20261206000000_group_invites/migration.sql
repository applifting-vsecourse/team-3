-- #352 Pozvánka do skupiny: odkazy bez schvalování (víc na skupinu, platnost, limit lidí, autor),
-- osobní pozvánky e-mailem (adresa jen dokud čeká), u člena přes jakou pozvánku přišel a upozornění
-- správcům. Jedna migrace místo pěti z vývoje (review #631), razítko po všech migracích v main.

-- CreateEnum
CREATE TYPE "group_invite_kind" AS ENUM ('link', 'email');

-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'group_invite_joined';

-- AlterTable
ALTER TABLE "group_member" ADD COLUMN     "joinedVia" "group_invite_kind";

-- CreateTable
CREATE TABLE "group_invite" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "maxUses" INTEGER NOT NULL,
    "useCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_invite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "group_email_invite" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "email" VARCHAR(254),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_email_invite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "group_invite_code_key" ON "group_invite"("code");

-- CreateIndex
CREATE INDEX "group_invite_groupId_expiresAt_idx" ON "group_invite"("groupId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "group_email_invite_code_key" ON "group_email_invite"("code");

-- CreateIndex
CREATE INDEX "group_email_invite_groupId_createdAt_idx" ON "group_email_invite"("groupId", "createdAt");

-- AddForeignKey
ALTER TABLE "group_invite" ADD CONSTRAINT "group_invite_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_invite" ADD CONSTRAINT "group_invite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "group_email_invite" ADD CONSTRAINT "group_email_invite_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

