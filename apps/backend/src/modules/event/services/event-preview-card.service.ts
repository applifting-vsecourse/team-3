import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { activityPhotoPath } from '@/modules/event/domain/activity-photo';
import {
  PREVIEW_CARD_SIZE,
  previewCardOverlay,
  previewCardVersion,
  type PreviewCardFaces,
  type PreviewCardFacts,
} from '@/modules/event/domain/event-preview-card';
import { ImageRepository } from '@/modules/image/repositories/image.repository';
import { BytesCache, type Made, type Served } from '@/shared/cache/bytes-cache';
import { loadFace } from '@/shared/text/text-path';
import { Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';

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

const HOUR_MS = 60 * 60 * 1000;
/** A card has about 100 kB; an hour outlasts the burst of downloads after a link is shared. */
const CARD_LIMITS = {
  maxEntries: 100,
  maxBytes: 12 * 1024 * 1024,
  ttlMs: HOUR_MS,
};
/** The library's 66 photos have 5 MB together, the largest 190 kB. */
const PHOTO_LIMITS = {
  maxEntries: 40,
  maxBytes: 4 * 1024 * 1024,
  ttlMs: HOUR_MS,
};

type CardPhoto = { imageKey: string | null; activitySlug: string };

/**
 * Draws the picture of an event's link preview (N44): the photo — the organizer's upload, else
 * the activity's from the library, else the band's plain green — under the card's drawing.
 */
@Injectable()
export class EventPreviewCardService {
  private readonly logger = new Logger(EventPreviewCardService.name);
  private faces: PreviewCardFaces | undefined;
  private readonly cards = new BytesCache(CARD_LIMITS);
  private readonly activityPhotos = new BytesCache(PHOTO_LIMITS);

  constructor(private readonly images: ImageRepository) {}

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

  /**
   * The event's card as a JPEG, 1200 × 630, drawn once for what is on it now. The caller has
   * just read the event and checked it may be shown: a kept card must not outlive that.
   * `keep: false`: the photo couldn't be had and the card is on the plain band for now.
   */
  card(
    eventId: string,
    facts: PreviewCardFacts,
    photo: CardPhoto,
    frontendUrl: string,
  ): Promise<Served> {
    const key = `${eventId}:${previewCardVersion(facts, photo)}`;
    return this.cards.getOrMake(key, () =>
      this.draw(facts, photo, frontendUrl),
    );
  }

  private async draw(
    facts: PreviewCardFacts,
    photo: CardPhoto,
    frontendUrl: string,
  ): Promise<Made> {
    const { width, height } = PREVIEW_CARD_SIZE;
    const { source, keep, shared } = await this.photo(photo, frontendUrl);
    const base = source
      ? sharp(source).rotate().resize(width, height, { fit: 'cover' })
      : sharp({
          create: { width, height, channels: 3, background: '#0F3626' },
        });
    const overlay = Buffer.from(previewCardOverlay(facts, this.loadFaces()));
    try {
      const bytes = await base
        .composite([{ input: overlay, top: 0, left: 0 }])
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
      return { bytes, keep };
    } catch (error) {
      // a damaged activity photo must not fail every card of the activity until it expires
      if (shared) this.activityPhotos.delete(photo.activitySlug);
      throw error;
    }
  }

  /**
   * The photo's bytes, or null for the plain band. `keep: false` when it isn't the photo the card
   * should have: the upload is gone, or the activity's couldn't be fetched. `shared`: it is the
   * activity's, kept for its other events too.
   */
  private async photo(
    { imageKey, activitySlug }: CardPhoto,
    frontendUrl: string,
  ): Promise<{ source: Buffer | null; keep: boolean; shared: boolean }> {
    if (imageKey) {
      const image = await this.images.findImage(imageKey);
      if (image) {
        return { source: Buffer.from(image.data), keep: true, shared: false };
      }
    }
    const keep = imageKey === null;
    const publicPath = activityPhotoPath(activitySlug);
    if (!publicPath) return { source: null, keep, shared: false };
    try {
      const { bytes } = await this.activityPhotos.getOrMake(
        activitySlug,
        async () => {
          const data = await this.loadActivityPhoto(
            activitySlug,
            new URL(publicPath, frontendUrl),
          );
          // sharp rejects an empty buffer before the drawing can evict it.
          if (data.length === 0) throw new Error('Empty activity photo');
          return { bytes: data, keep: true };
        },
      );
      return { source: bytes, keep, shared: true };
    } catch (error) {
      this.logger.warn(
        `Activity photo ${activitySlug} for a preview: ${String(error)}`,
      );
      return { source: null, keep: false, shared: false };
    }
  }

  private async loadActivityPhoto(slug: string, url: URL): Promise<Buffer> {
    try {
      return await readFile(join(LIBRARY_DIR, `${slug}-960.webp`));
    } catch {
      // deployed: no frontend beside the backend, the frontend serves it
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    const type = response.headers.get('content-type') ?? '';
    // the frontend answers a missing file with the app's page and 200
    if (!response.ok || !type.startsWith('image/')) {
      throw new Error(`${response.status} ${type}`);
    }
    return Buffer.from(await response.arrayBuffer());
  }
}
