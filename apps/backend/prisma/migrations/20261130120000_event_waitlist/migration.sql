-- Čekací listina plné akce (PO-08, #547): mimo participation, aby se čekající nikdy nepočítal
-- do kapacity ani do seznamů; uvolněné místo se dozví všichni čekající (place_freed)
-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'place_freed';

-- CreateTable
CREATE TABLE "event_waitlist" (
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notifiedAt" TIMESTAMP(3),

    CONSTRAINT "event_waitlist_pkey" PRIMARY KEY ("eventId","userId")
);

-- CreateIndex
CREATE INDEX "event_waitlist_userId_idx" ON "event_waitlist"("userId");

-- AddForeignKey
ALTER TABLE "event_waitlist" ADD CONSTRAINT "event_waitlist_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_waitlist" ADD CONSTRAINT "event_waitlist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

