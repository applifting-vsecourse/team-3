-- #464: the organizer (with the reason) and the participants hear the superadmin deactivated an event
ALTER TYPE "notification_type" ADD VALUE 'event_hidden';
ALTER TYPE "notification_type" ADD VALUE 'event_hidden_organizer';
