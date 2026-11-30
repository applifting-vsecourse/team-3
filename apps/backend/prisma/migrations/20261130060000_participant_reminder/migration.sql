-- PO-13: the participant's reminder a day before also in the centre, and one e-mail switch per group (all on)
ALTER TYPE "notification_type" ADD VALUE 'participant_reminder';

ALTER TABLE "user" ADD COLUMN     "emailReminders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "emailEventUpdates" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "emailRequests" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "emailMessages" BOOLEAN NOT NULL DEFAULT true;
