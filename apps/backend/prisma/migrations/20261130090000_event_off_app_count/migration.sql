-- Lidé mimo aplikaci (#556): počítají se do obsazenosti, minima i maxima.
ALTER TABLE "event" ADD COLUMN "offAppCount" INTEGER NOT NULL DEFAULT 0;

-- Nikdy záporné; strop maxima hlídá doména pod zámkem akce.
ALTER TABLE "event" ADD CONSTRAINT "event_offAppCount_nonnegative" CHECK ("offAppCount" >= 0);
