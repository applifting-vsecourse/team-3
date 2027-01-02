-- A month of Plus runs from the day it was bought, not from the 1st.
ALTER TABLE "subscription" ADD COLUMN "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Who has Plus now keeps the refill on the 1st until it ends: counted from their day of purchase,
-- what they used in December would take from what January already gave them.
UPDATE "subscription"
SET "startedAt" = date_trunc('month', now() AT TIME ZONE 'Europe/Prague') AT TIME ZONE 'Europe/Prague' AT TIME ZONE 'UTC';

-- How many people got the promotion's upozornění: once somebody did, cancelling doesn't give it back.
ALTER TABLE "event_promotion" ADD COLUMN "notifiedCount" INTEGER NOT NULL DEFAULT 0;

-- The upozornění of one promotion share the moment they were written at.
UPDATE "event_promotion" AS promotion
SET "notifiedCount" = (
  SELECT count(*)
  FROM "notification"
  WHERE "notification"."type"::text = 'event_promoted'
    AND "notification"."targetId" = promotion."eventId"
    AND "notification"."createdAt" = promotion."notifiedAt"
)
WHERE promotion."notifiedAt" IS NOT NULL;

-- The calendar month of use: nothing reads it any more, and "startsAt" says the same.
DROP INDEX "topping_userId_source_period_idx";
DROP INDEX "event_promotion_userId_source_period_idx";
ALTER TABLE "topping" DROP COLUMN "period";
ALTER TABLE "event_promotion" DROP COLUMN "period";
CREATE INDEX "topping_userId_source_startsAt_idx" ON "topping"("userId", "source", "startsAt");
CREATE INDEX "event_promotion_userId_source_startsAt_idx" ON "event_promotion"("userId", "source", "startsAt");
