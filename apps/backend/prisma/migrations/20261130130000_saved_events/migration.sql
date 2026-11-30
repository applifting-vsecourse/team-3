-- Uložené akce (PO-07, #546): a bookmark „na později“, no place, not counted anywhere
-- CreateTable
CREATE TABLE "saved_event" (
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_event_pkey" PRIMARY KEY ("userId","eventId")
);

-- CreateIndex
CREATE INDEX "saved_event_eventId_idx" ON "saved_event"("eventId");

-- AddForeignKey
ALTER TABLE "saved_event" ADD CONSTRAINT "saved_event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_event" ADD CONSTRAINT "saved_event_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
