-- #352: adresa pozvaného jen dokud pozvánka čeká; použité, zrušené a vypršelé pozvánky adresu ztratí
ALTER TABLE "group_email_invite" ALTER COLUMN "email" DROP NOT NULL;
UPDATE "group_email_invite" SET "email" = NULL
WHERE "usedAt" IS NOT NULL OR "revokedAt" IS NOT NULL OR "expiresAt" <= CURRENT_TIMESTAMP;
