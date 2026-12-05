-- Správci skupiny dostanou upozornění v centru, když se někdo přidá přes odkaz s pozvánkou (#352)
-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'group_invite_joined';
