import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { NewImage, StoredImage } from '@/modules/image/domain/uploaded-image';
import { Injectable } from '@nestjs/common';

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

@Injectable()
export class ImageRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * An uploaded image by its key, or its small variant for the cards; null
   * when there is none. `profilePhoto`: it is someone's profile photo (#64),
   * which only some may see, so no shared cache may keep it. Null too for the poster of an
   * event the superadmin hid (QA-A381).
   */
  async findImage(
    key: string,
    size: 'full' | 'small' = 'full',
  ): Promise<StoredImage | null> {
    const image = await this.prisma.uploadedImage.findUnique({
      where: { key },
      select: {
        contentType: true,
        data: size === 'full',
        small: size === 'small',
        user: { select: { id: true } },
        event: { select: { status: true } },
      },
    });
    if (!image) return null;
    // the superadmin hid the event: its poster goes with it, not left public (QA-A381, DSA art. 16)
    if (image.event?.status === 'hidden') return null;
    const data = size === 'small' ? image.small : image.data;
    return data
      ? { contentType: image.contentType, data, profilePhoto: !!image.user }
      : null;
  }
}
