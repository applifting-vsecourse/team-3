import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ACTIVITY_PHOTO_SLUGS, activityPhotoPath } from './activity-photo';

// the frontend's photo library, in the same repo (src/modules/event/domain → apps/frontend)
const LIBRARY = join(
  __dirname,
  '../../../../../frontend/src/assets/activity-photos',
);

describe('activity photos of the link preview (#511)', () => {
  it('the list is the frontend library’s, photo for photo', () => {
    const files = new Set(readdirSync(LIBRARY));
    // as the card, which takes a photo only in both widths (`lib/image.ts`'s library)
    const inLibrary = [...files]
      .map((name) => /^(.+)-960\.webp$/.exec(name)?.[1])
      .filter(
        (slug): slug is string =>
          slug !== undefined && files.has(`${slug}-480.webp`),
      )
      .sort();

    expect(inLibrary.length).toBeGreaterThan(0);
    expect([...ACTIVITY_PHOTO_SLUGS].sort()).toEqual(inLibrary);
  });

  it('a known activity: its stable path', () => {
    expect(activityPhotoPath('volejbal')).toBe('/og/aktivity/volejbal.webp');
  });

  it('an activity without a photo yet: none', () => {
    expect(activityPhotoPath('nova-aktivita')).toBeNull();
  });
});
