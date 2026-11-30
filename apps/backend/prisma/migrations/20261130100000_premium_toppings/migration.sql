-- Tarif Plus a topování akce (#354, #69): použitá topování, odkud jsou a kdy běží.
-- CreateEnum
CREATE TYPE "topping_source" AS ENUM ('plan', 'purchased');

-- CreateTable
CREATE TABLE "topping" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "source" "topping_source" NOT NULL,
    "period" VARCHAR(7),
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "refundedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topping_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "topping_userId_source_period_idx" ON "topping"("userId", "source", "period");

-- CreateIndex
CREATE INDEX "topping_eventId_idx" ON "topping"("eventId");

-- Topované akce jdou v seznamech první (#69)
-- CreateIndex
CREATE INDEX "event_promotedUntil_idx" ON "event"("promotedUntil");

-- AddForeignKey
ALTER TABLE "topping" ADD CONSTRAINT "topping_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topping" ADD CONSTRAINT "topping_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
