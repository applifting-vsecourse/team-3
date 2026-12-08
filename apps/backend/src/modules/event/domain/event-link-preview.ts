/**
 * The link preview of `/akce/:id` (#511): what WhatsApp, Messenger, iMessage and Facebook show
 * when someone shares an event — its title, when, where, how full, and its photo. Crawlers run
 * no JavaScript, so nginx sends them here (as for the invite, `invite-preview.ts`, #475) and
 * this small page carries the Open Graph tags; a person who lands here goes on to the SPA by the
 * meta refresh or the link. No script, so nothing for a CSP to allow.
 *
 * Only a public event (`visibility` `public`), published or cancelled, gets its details: the
 * preview stays cached at Meta and Apple and travels further than the link. A link-only
 * (`private`) or members-only event, a hidden, deleted or unknown one get the same generic page
 * as the rest of the site, so the page tells nothing more than the SPA's shell does.
 */
import { formatShortStart } from '@/modules/notification/domain/format-when';
import { escapeHtml } from '@/shared/text/escape-html';
import { ACTIVITY_PHOTO_SIZE, activityPhotoPath } from './activity-photo';
import { takenPlaces } from './capacity';
import type { EventDetail } from './event';
import { isEventOver } from './event-over';
import {
  PREVIEW_CARD_SIZE,
  previewCardFacts,
  previewCardVersion,
} from './event-preview-card';

/** The site's own preview, as `apps/frontend/index.html` has it. */
export const EVENT_PREVIEW_GENERIC_TITLE =
  'HobbyHub – akce a parťáci na koníčky';
export const EVENT_PREVIEW_GENERIC_DESCRIPTION =
  'HobbyHub – najdi partu na sport, hry a další koníčky ve svém okolí.';
/** The static picture from the frontend's `public/` (1200 × 630). */
export const EVENT_PREVIEW_DEFAULT_IMAGE_PATH = '/og-hobbyhub.png';
const DEFAULT_IMAGE_ALT = 'Logo HobbyHub na zeleném pozadí';

/**
 * An event's id as the app makes it: a Prisma cuid, or a UUID (the seed's). nginx's location
 * for `/akce/:id` matches the same two shapes; anything else never goes back into the page.
 */
export const EVENT_ID_PATTERN =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|c[0-9a-z]{20,30})$/;

export type EventPreviewFacts = Pick<
  EventDetail,
  | 'title'
  | 'activity'
  | 'startsAt'
  | 'endsAt'
  | 'address'
  | 'locality'
  | 'capacity'
  | 'maxParticipants'
  | 'imageKey'
  | 'visibility'
  | 'status'
>;

/** Whether the preview may name the event: public, and published or cancelled. */
export const isPreviewable = (
  event: Pick<EventPreviewFacts, 'visibility' | 'status'>,
): boolean =>
  event.visibility === 'public' &&
  (event.status === 'published' || event.status === 'cancelled');

/** „1 člověk“, „3 lidi“, „5 lidí“, as the frontend's `peopleLabel`. */
const peopleLabel = (count: number): string => {
  if (count === 1) return '1 člověk';
  if (count >= 2 && count <= 4) return `${count} lidi`;
  return `${count} lidí`;
};

/**
 * How full it is, as the share images write it (`shareOccupancy`, DESIGN.md › Share sheet):
 * „3 z 8 · chybí 1“ below the minimum, „8 z 12 · koná se“, „8 z 8 · plno“; without a maximum
 * „5 lidí · koná se“.
 */
export const previewOccupancy = (
  event: Pick<EventPreviewFacts, 'capacity' | 'maxParticipants'>,
): string => {
  const { missingToMin, isFull } = event.capacity;
  // people outside the app (#556) hold places too, as on the detail and the share images
  const taken = takenPlaces(event.capacity);
  const count =
    event.maxParticipants === null
      ? peopleLabel(taken)
      : `${taken} z ${event.maxParticipants}`;
  if (missingToMin > 0) return `${count} · chybí ${missingToMin}`;
  return `${count} · ${isFull ? 'plno' : 'koná se'}`;
};

/** „Hala Pankrác · Praha 4“: the address before its first comma, and the locality. */
export const previewPlace = (
  event: Pick<EventPreviewFacts, 'address' | 'locality'>,
): string => {
  const place = event.address.split(',')[0]?.trim() || event.address.trim();
  return place === event.locality.name
    ? place
    : `${place} · ${event.locality.name}`;
};

/**
 * „So 5. 12. · 17:00 · Mírové náměstí · Ústí nad Orlicí · 4 z 12 · chybí 2“. A cancelled event
 * starts with „Zrušeno“ and one that is over with „Proběhlo“, both without the occupancy, which
 * no longer means anything.
 */
export const eventPreviewDescription = (
  event: EventPreviewFacts,
  now: Date,
): string => {
  const facts = [formatShortStart(event.startsAt), previewPlace(event)];
  if (event.status === 'cancelled') return ['Zrušeno', ...facts].join(' · ');
  if (isEventOver(event, now)) return ['Proběhlo', ...facts].join(' · ');
  return [...facts, previewOccupancy(event)].join(' · ');
};

export type EventPreviewInput = {
  /** The id from the link, as it came. */
  id: string;
  /** The event, or null when there is no such event. */
  event: EventPreviewFacts | null;
  /** The configured origin, never the request's Host. */
  frontendUrl: string;
  now: Date;
};

export type PreviewImage = {
  url: string;
  alt: string;
  /** Known for the library's and the site's pictures; an uploaded one keeps its own shape (#77). */
  size: { width: number; height: number } | null;
  /** So a crawler needn't guess it from the address (review #577). */
  type: 'image/webp' | 'image/png' | 'image/jpeg';
};

/**
 * The preview's picture, as the event card picks it (`photoOf` in the frontend's `lib/image.ts`):
 * the organizer's upload (#77), or else the activity's photo from the library, which the
 * frontend's build serves at `/og/aktivity/<slug>.webp`; the site's own picture for an activity
 * without one, and for the generic preview (null).
 */
export const eventPreviewImage = (
  // only what the picture needs, so a group's invite (#352) picks its photo the same way
  event: {
    title: string;
    imageKey: string | null;
    activity: { slug: string; name: string };
  } | null,
  frontendUrl: string,
): PreviewImage => {
  // the uploaded photo (#77) is served by the backend on the same origin under /api
  if (event?.imageKey) {
    return {
      url: new URL(`/api/images/${event.imageKey}`, frontendUrl).toString(),
      alt: event.title,
      size: null,
      type: 'image/webp', // every upload is re-encoded to WebP
    };
  }
  const activityPhoto = event ? activityPhotoPath(event.activity.slug) : null;
  if (event && activityPhoto) {
    return {
      url: new URL(activityPhoto, frontendUrl).toString(),
      alt: event.activity.name,
      size: ACTIVITY_PHOTO_SIZE,
      type: 'image/webp',
    };
  }
  return {
    url: new URL(EVENT_PREVIEW_DEFAULT_IMAGE_PATH, frontendUrl).toString(),
    alt: DEFAULT_IMAGE_ALT,
    size: { width: 1200, height: 630 },
    type: 'image/png',
  };
};

/**
 * The card drawn for a shown event (N44, `event-preview-card.ts`): its photo with the title, the
 * line and „Chybí 1“ over it. The address carries a fingerprint of what is on it, so a chat app
 * that keeps pictures by URL gets a new one once the count changes.
 */
export const eventPreviewCard = (
  id: string,
  event: EventPreviewFacts,
  frontendUrl: string,
  now: Date,
): PreviewImage => {
  const version = previewCardVersion(previewCardFacts(event, now), {
    imageKey: event.imageKey,
    activitySlug: event.activity.slug,
  });
  return {
    url: new URL(
      `/api/events/${id}/preview-image?v=${version}`,
      frontendUrl,
    ).toString(),
    alt: event.title,
    size: PREVIEW_CARD_SIZE,
    type: 'image/jpeg',
  };
};

export const eventPreviewHtml = ({
  id,
  event,
  frontendUrl,
  now,
}: EventPreviewInput): string => {
  const isWellFormed = EVENT_ID_PATTERN.test(id);
  const shown =
    isWellFormed && event !== null && isPreviewable(event) ? event : null;
  // og:url is the event's link itself, what a person opens from the preview; nginx sends a
  // crawler that comes there back here, whose og:url is the same, so the chain ends
  const canonical = new URL(
    isWellFormed ? `/akce/${id}` : '/',
    frontendUrl,
  ).toString();
  // a person goes on with `z=nahled`, which nginx never sends back here: no loop between the
  // event and its preview, also for Viber's in-app browser, which says "Viber" as its crawler
  const target = isWellFormed
    ? new URL(`/akce/${id}?z=nahled`, frontendUrl).toString()
    : canonical;
  const image = shown
    ? eventPreviewCard(id, shown, frontendUrl, now)
    : eventPreviewImage(null, frontendUrl);

  const title = escapeHtml(shown ? shown.title : EVENT_PREVIEW_GENERIC_TITLE);
  const description = escapeHtml(
    shown
      ? eventPreviewDescription(shown, now)
      : EVENT_PREVIEW_GENERIC_DESCRIPTION,
  );
  const imageUrl = escapeHtml(image.url);
  const to = escapeHtml(target);
  const imageSize = image.size
    ? `
    <meta property="og:image:width" content="${image.size.width}" />
    <meta property="og:image:height" content="${image.size.height}" />`
    : '';

  return `<!doctype html>
<html lang="cs">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta name="robots" content="noindex" />
    <meta property="og:site_name" content="HobbyHub" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="cs_CZ" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:image" content="${imageUrl}" />${imageSize}
    <meta property="og:image:type" content="${image.type}" />
    <meta property="og:image:alt" content="${escapeHtml(image.alt)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${imageUrl}" />
    <meta http-equiv="refresh" content="0;url=${to}" />
  </head>
  <body>
    <p><a href="${to}">Pokračovat na HobbyHub</a></p>
  </body>
</html>
`;
};
