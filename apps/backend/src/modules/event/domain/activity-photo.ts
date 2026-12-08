/**
 * The activity photos of the link preview (#511): the event card's photo library
 * (`apps/frontend/src/assets/activity-photos`, DESIGN.md › Event card), whose 960 px files the
 * frontend's build also puts at a stable `/og/aktivity/<slug>.webp` (the Vite plugin
 * `og-photos.ts` there); in the bundle they have hashed names the backend can't know. The list
 * mirrors that folder, `activity-photo.spec.ts` checks the two stay the same.
 */
export const ACTIVITY_PHOTO_SLUGS: ReadonlySet<string> = new Set([
  'atletika',
  'badminton',
  'basketbal',
  'beh',
  'bojova-umeni',
  'box-a-kickbox',
  'brusleni',
  'coding',
  'ctenarsky-klub',
  'cyklistika',
  'debatni-klub',
  'deskove-hry',
  'florbal',
  'fotbal',
  'fotografie',
  'geocaching',
  'golf',
  'improvizace',
  'jam-session',
  'jazykovy-tandem',
  'jina-hra',
  'jina-komunita',
  'jine-kvizy-a-jazyky',
  'jine-tvoreni',
  'jiny-outdoor',
  'jiny-pohyb',
  'jiny-raketovy-sport',
  'jiny-tymovy-sport',
  'joga',
  'karetni-hry',
  'komunitni-zahrada',
  'kresleni',
  'kulecnik',
  'kuzelky',
  'ledni-hokej',
  'lezeni',
  'nohejbal',
  'nordic-walking',
  'padel',
  'petanque',
  'pilates',
  'plavani',
  'pomoc-v-utulku',
  'pub-kviz',
  'rpg',
  'rukodelna-dilna',
  'rybareni',
  'sachy',
  'sborovy-zpev',
  'sipky-a-bowling',
  'sousedska-pomoc',
  'spolecne-vareni',
  'squash',
  'stolni-tenis',
  'tanec',
  'tenis',
  'turistika',
  'uklid-prirody',
  'ultimate',
  'unikove-hry',
  'via-ferrata',
  'videohry',
  'vodactvi',
  'volejbal',
  'workout',
  'zimni-sporty',
]);

/** Where the frontend serves an activity's photo, under its slug. */
export const ACTIVITY_PHOTO_PATH = '/og/aktivity';
/** Every photo of the library is 3 : 2, the large one 960 × 640. */
export const ACTIVITY_PHOTO_SIZE = { width: 960, height: 640 } as const;

/** The path of an activity's photo, or null where the library has none (a new activity). */
export const activityPhotoPath = (slug: string): string | null =>
  ACTIVITY_PHOTO_SLUGS.has(slug) ? `${ACTIVITY_PHOTO_PATH}/${slug}.webp` : null;
