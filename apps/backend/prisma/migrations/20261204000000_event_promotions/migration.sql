-- Propagace akce (#104): doporučení lidem se stejným zájmem v okolí, jiná služba než topování.
-- AlterEnum
ALTER TYPE "payment_type" ADD VALUE 'event_promotion';

-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'event_promoted';

-- AlterTable
ALTER TABLE "user" ADD COLUMN "emailRecommendations" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "event_promotion" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "source" "topping_source" NOT NULL,
    "period" VARCHAR(7),
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "refundedAt" TIMESTAMP(3),
    "notifiedAt" TIMESTAMP(3),
    "emailedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_promotion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "event_promotion_userId_source_period_idx" ON "event_promotion"("userId", "source", "period");

-- CreateIndex
CREATE INDEX "event_promotion_eventId_idx" ON "event_promotion"("eventId");

-- CreateIndex
CREATE INDEX "event_promotion_endsAt_idx" ON "event_promotion"("endsAt");

-- AddForeignKey
ALTER TABLE "event_promotion" ADD CONSTRAINT "event_promotion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_promotion" ADD CONSTRAINT "event_promotion_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
