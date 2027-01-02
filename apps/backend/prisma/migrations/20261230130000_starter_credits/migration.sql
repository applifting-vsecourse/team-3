-- Zdarma na začátek: třetí zdroj topování a promování vedle tarifu a dokoupených.
-- AlterEnum
ALTER TYPE "topping_source" ADD VALUE 'starter';

-- Kolik akcí jen pro členy už účet založil zdarma. Dřív založené se nepočítají, proto všichni od 0.
-- AlterTable
ALTER TABLE "user" ADD COLUMN "starterMembersOnlyUsed" INTEGER NOT NULL DEFAULT 0;
