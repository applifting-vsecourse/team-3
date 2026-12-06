import { Prisma } from '@/generated/prisma/client';
import { NewImage } from '@/shared/image/uploaded-image';

/**
 * Stores a new image inside the caller's transaction (#77) and returns its
 * key. The caller points its event or group at it and then deletes the
 * previous one with `deleteImage`, so a replaced image leaves nothing behind.
 */
export async function createImage(
  tx: Prisma.TransactionClient,
  image: NewImage,
): Promise<string> {
  const created = await tx.uploadedImage.create({
    data: {
      contentType: image.contentType,
      // a copy backed by a plain ArrayBuffer, as Prisma's Bytes wants
      data: Uint8Array.from(image.data),
      size: image.data.length,
      small: Uint8Array.from(image.small),
    },
    select: { key: true },
  });
  return created.key;
}

/**
 * Copies a stored image to a new random key inside the caller's transaction
 * and returns it; null when there is no such image. A profile photo whose
 * audience narrows gets a new address this way (#64): whoever kept the old
 * one is left with a 404 once the caller deletes it.
 */
export async function copyImage(
  tx: Prisma.TransactionClient,
  key: string,
): Promise<string | null> {
  const image = await tx.uploadedImage.findUnique({
    where: { key },
    select: { contentType: true, data: true, size: true, small: true },
  });
  if (!image) return null;
  const created = await tx.uploadedImage.create({
    data: image,
    select: { key: true },
  });
  return created.key;
}

export async function deleteImage(
  tx: Prisma.TransactionClient,
  key: string,
): Promise<void> {
  await tx.uploadedImage.delete({ where: { key } });
}
