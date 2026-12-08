-- QA-A062 „Dát vědět lidem z minula“: upozornění lidem z minulé akce na její další termín.

-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'event_repeated';

-- Lidem z jedné minulé akce jde dát vědět jen jednou (review #735)
-- AlterTable
ALTER TABLE "event" ADD COLUMN "pastNotifiedAt" TIMESTAMP(3);
