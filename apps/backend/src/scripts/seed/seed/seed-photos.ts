import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '@/core/prisma/prisma.service';
import { createImage, deleteImage } from '@/shared/image/image-records';
import { resizeImage } from '@/shared/image/resize-image';

/** The row that says which set of photos this database already got. */
export const SEED_PHOTOS_KEY = 'demo-profile-photos';
/** Raise it when photos are added: accounts that still have none then get theirs. */
export const SEED_PHOTOS_VERSION = 1;

const PHOTOS_DIR = join(__dirname, '../photos');
const EXTENSION = '.webp';

export type SeedPhotoAccount = {
  userId: string;
  username: string;
  created: boolean;
};

/**
 * Profile photos of the demo accounts (`photos/<username>.webp`, generated people who don't
 * exist), so Najdi parťáka shows faces in the demo. An account with a photo keeps it. The whole
 * set is handed out once per version, later only to accounts just created: a photo that a
 * tester removed would otherwise be back after every restart.
 */
export async function seedPhotos(
  prisma: PrismaService,
  accounts: readonly SeedPhotoAccount[],
): Promise<void> {
  const state = await prisma.seedState.findUnique({
    where: { key: SEED_PHOTOS_KEY },
  });
  const isDone = state?.version === SEED_PHOTOS_VERSION;
  const waiting = isDone ? accounts.filter(({ created }) => created) : accounts;
  if (waiting.length > 0) {
    const available = new Set(await readdir(PHOTOS_DIR));
    let added = 0;
    for (const { userId, username } of waiting) {
      const file = `${username}${EXTENSION}`;
      if (!available.has(file)) continue;
      if (await addPhoto(prisma, userId, join(PHOTOS_DIR, file))) added++;
    }
    console.log(`Seed profile photos: ${added} added`);
  }
  if (isDone) return;
  await prisma.seedState.upsert({
    where: { key: SEED_PHOTOS_KEY },
    create: { key: SEED_PHOTOS_KEY, version: SEED_PHOTOS_VERSION },
    update: { version: SEED_PHOTOS_VERSION },
  });
}

async function addPhoto(
  prisma: PrismaService,
  userId: string,
  path: string,
): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { photoImageKey: true },
  });
  if (!user || user.photoImageKey) return false;
  const resized = await resizeImage(await readFile(path));
  if (typeof resized === 'string') {
    throw new Error(`Seed photo ${path} is not usable: ${resized}`);
  }
  return prisma.$transaction(async (tx) => {
    const key = await createImage(tx, {
      contentType: 'image/webp',
      ...resized,
    });
    // only while there is still none: someone may be uploading their own right now
    const { count } = await tx.user.updateMany({
      where: { id: userId, photoImageKey: null },
      data: { photoImageKey: key },
    });
    if (count === 0) await deleteImage(tx, key);
    return count > 0;
  });
}
