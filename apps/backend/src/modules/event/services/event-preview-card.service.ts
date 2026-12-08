import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PrismaService } from '@/core/prisma/prisma.service';
import { activityPhotoPath } from '@/modules/event/domain/activity-photo';
import {
  PREVIEW_CARD_SIZE,
  previewCardOverlay,
  type PreviewCardFaces,
  type PreviewCardFacts,
} from '@/modules/event/domain/event-preview-card';
import { sharp } from '@/shared/sharp';
import { loadFace } from '@/shared/text/text-path';
import { Injectable, Logger } from '@nestjs/common';

/** The @fontsource files of a weight, Latin first, then Czech's ě š č ř ž ů (latin-ext). */
const fontFiles = (pkg: string, name: string, weight: number): string[] =>
  ['latin', 'latin-ext'].map((subset) =>
    require.resolve(`${pkg}/files/${name}-${subset}-${weight}-normal.woff`),
  );

/**
 * Where the activity photos are in a checkout of the monorepo (dev, tests): the frontend's
 * library, `<slug>-960.webp`. The deployed backend has no frontend beside it and fetches the
 * same file from the frontend's origin (`/og/aktivity/<slug>.webp`, `og-photos.ts`).
 */
const LIBRARY_DIR = resolve(
  process.cwd(),
  '../frontend/src/assets/activity-photos',
);

/**
 * Draws the picture of an event's link preview (N44): the photo — the organizer's upload, else
 * the activity's from the library, else the band's plain green — under the card's drawing.
 */
@Injectable()
export class EventPreviewCardService {
  private readonly logger = new Logger(EventPreviewCardService.name);
  private faces: PreviewCardFaces | undefined;

  constructor(private readonly prisma: PrismaService) {}

  private loadFaces(): PreviewCardFaces {
    this.faces ??= {
      title: loadFace(fontFiles('@fontsource/geist', 'geist', 600)),
      body: loadFace(fontFiles('@fontsource/geist', 'geist', 400)),
      logo: loadFace(
        fontFiles(
          '@fontsource/bricolage-grotesque',
          'bricolage-grotesque',
          700,
        ),
      ),
    };
    return this.faces;
  }

  /** The card as a JPEG, 1200 × 630. */
  async render(
    facts: PreviewCardFacts,
    photo: { imageKey: string | null; activitySlug: string },
    frontendUrl: string,
  ): Promise<Buffer> {
    const { width, height } = PREVIEW_CARD_SIZE;
    const source = await this.photo(photo, frontendUrl);
    const base = source
      ? sharp(source).rotate().resize(width, height, { fit: 'cover' })
      : sharp({
          create: { width, height, channels: 3, background: '#0F3626' },
        });
    const overlay = Buffer.from(previewCardOverlay(facts, this.loadFaces()));
    return base
      .composite([{ input: overlay, top: 0, left: 0 }])
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  }

  /** The photo's bytes, or null for the plain band (none, or it couldn't be had). */
  private async photo(
    {
      imageKey,
      activitySlug,
    }: { imageKey: string | null; activitySlug: string },
    frontendUrl: string,
  ): Promise<Buffer | null> {
    if (imageKey) {
      const image = await this.prisma.uploadedImage.findUnique({
        where: { key: imageKey },
        select: { data: true },
      });
      if (image) return Buffer.from(image.data);
    }
    const publicPath = activityPhotoPath(activitySlug);
    if (!publicPath) return null;
    try {
      return await readFile(join(LIBRARY_DIR, `${activitySlug}-960.webp`));
    } catch {
      // deployed: no frontend beside the backend, the frontend serves it
    }
    try {
      const response = await fetch(new URL(publicPath, frontendUrl), {
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      this.logger.warn(
        `Activity photo ${activitySlug} for a preview: ${String(error)}`,
      );
    }
    return null;
  }
}
