-- Odebraný a zablokovaný člen skupiny dostane upozornění v centru (#63)
-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'group_member_removed';
ALTER TYPE "notification_type" ADD VALUE 'group_member_blocked';
