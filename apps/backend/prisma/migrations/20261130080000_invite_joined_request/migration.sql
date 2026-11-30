-- #554, review #564: the invite's notice that carries the newcomer's friend request gets its own
-- type, so deciding the request deletes it by type, not by matching its text. A new enum value
-- can't be used in the transaction that adds it, so the old rows move in the next migration.
ALTER TYPE "notification_type" ADD VALUE 'friend_invite_joined_request';
