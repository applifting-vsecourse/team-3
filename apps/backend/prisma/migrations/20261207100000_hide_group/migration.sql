-- Deaktivace skupiny superadminem (#71)
ALTER TYPE "group_status" ADD VALUE 'hidden';
ALTER TYPE "moderation_action_type" ADD VALUE 'hide_group';
