-- Přátelství a upozornění, která vložil seed (#460): mizí s další verzí testovacích dat
ALTER TABLE "seed_state" ADD COLUMN "friendshipIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "notificationIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
