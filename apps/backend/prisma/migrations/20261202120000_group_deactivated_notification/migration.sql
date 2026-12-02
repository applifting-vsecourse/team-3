-- Členové deaktivované skupiny dostanou upozornění „Skupina už není aktivní“ (#463, B-051)
-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'group_deactivated';
