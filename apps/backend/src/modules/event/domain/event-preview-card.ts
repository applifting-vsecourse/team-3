/**
 * The picture of an event's link preview (N44, Figma „N44 B“): the event's photo with the band's
 * green rising from the bottom, the title and „So 5. 12. · 17:00 · Praha 9 · 3 z 8“ over it, a
 * lime „Chybí 1“ top left while people are missing and the HobbyHub pill top right. One picture
 * for every app and device, 1200 × 630 (Open Graph's large image).
 *
 * This file is pure: what the card says (`previewCardFacts`) and its drawing over the photo as
 * SVG (`previewCardOverlay`), the text already turned into outlines (`text-path.ts`). The service
 * puts it on the photo with sharp.
 */
import { createHash } from 'node:crypto';
import { formatShortStart } from '@/modules/notification/domain/format-when';
import {
  baselineIn,
  fitText,
  textPathData,
  textWidth,
  type Face,
} from '@/shared/text/text-path';
import { takenPlaces } from './capacity';
import type { EventPreviewFacts } from './event-link-preview';
import { isEventOver } from './event-over';

export const PREVIEW_CARD_SIZE = { width: 1200, height: 630 } as const;

/** Figma draws the card at 298 px wide in a chat bubble; the picture is 1200. */
const S = PREVIEW_CARD_SIZE.width / 298;
const PAD = 12 * S;

/** The tokens the card uses (DESIGN.md › Colour): hero, on-hero, its muted text, lime. */
const HERO = '#0F3626';
const ON_HERO = '#F6F3EA';
const ON_HERO_MUTED = '#BCCBC0';
const LIME = '#B9F53C';
const ON_LIME = '#14201A';

export type PreviewCardFacts = {
  title: string;
  /** „So 5. 12. · 17:00 · Praha 9 · 3 z 8“; a cancelled or past one starts with that, no count. */
  line: string;
  /** „Chybí 1“ while the event is short of its minimum and still ahead; else none. */
  chip: string | null;
};

/** „1 člověk“, „3 lidi“, „5 lidí“, as the frontend's `peopleLabel`. */
const peopleLabel = (count: number): string => {
  if (count === 1) return '1 člověk';
  if (count >= 2 && count <= 4) return `${count} lidi`;
  return `${count} lidí`;
};

/** What the card says, from the same facts as the preview's text. */
export function previewCardFacts(
  event: EventPreviewFacts,
  now: Date,
): PreviewCardFacts {
  const when = [formatShortStart(event.startsAt), event.locality.name];
  if (event.status === 'cancelled') {
    return {
      title: event.title,
      line: ['Zrušeno', ...when].join(' · '),
      chip: null,
    };
  }
  if (isEventOver(event, now)) {
    return {
      title: event.title,
      line: ['Proběhlo', ...when].join(' · '),
      chip: null,
    };
  }
  const taken = takenPlaces(event.capacity);
  const count =
    event.maxParticipants === null
      ? peopleLabel(taken)
      : `${taken} z ${event.maxParticipants}`;
  const missing = event.capacity.missingToMin;
  return {
    title: event.title,
    line: [...when, count].join(' · '),
    chip: missing > 0 ? `Chybí ${missing}` : null,
  };
}

/**
 * A short fingerprint of everything on the card, for the picture's address: chat apps keep a
 * preview's picture by its URL, so a new count makes a new URL and a fresh picture.
 */
export function previewCardVersion(
  facts: PreviewCardFacts,
  photo: { imageKey: string | null; activitySlug: string },
): string {
  return createHash('sha1')
    .update(JSON.stringify([facts, photo.imageKey, photo.activitySlug]))
    .digest('hex')
    .slice(0, 10);
}

export type PreviewCardFaces = {
  /** Geist SemiBold: the title. */
  title: Face;
  /** Geist Regular: the line and the chip. */
  body: Face;
  /** Bricolage Grotesque Bold: the logo's word. */
  logo: Face;
};

const r = (n: number) => Math.round(n * 100) / 100;

/** A pill: a rounded box with one line of text, its outline already drawn. */
function pill({
  x,
  y,
  height,
  fill,
}: {
  x: number;
  y: number;
  height: number;
  fill: string;
}) {
  return (width: number) =>
    `<rect x="${r(x)}" y="${r(y)}" width="${r(width)}" height="${r(height)}" rx="${r(height / 2)}" fill="${fill}"/>`;
}

/** The logo mark on the band (Figma Logo/Mark, `logoGeometry.ts`): cream dots, a lime ring. */
function logoMark(x: number, y: number, size: number): string {
  const k = size / 28;
  const dots = [
    [7, 7],
    [21, 7],
    [7, 21],
  ]
    .map(
      ([cx, cy]) =>
        `<circle cx="${r(x + cx! * k)}" cy="${r(y + cy! * k)}" r="${r(5 * k)}" fill="${ON_HERO}"/>`,
    )
    .join('');
  return `${dots}<circle cx="${r(x + 21 * k)}" cy="${r(y + 21 * k)}" r="${r(3.9 * k)}" fill="none" stroke="${LIME}" stroke-width="${r(2.2 * k)}"/>`;
}

/** The card's drawing over the photo: the gradient, the chip, the logo pill and the text. */
export function previewCardOverlay(
  facts: PreviewCardFacts,
  faces: PreviewCardFaces,
): string {
  const { width, height } = PREVIEW_CARD_SIZE;
  const parts: string[] = [];

  // the band's green rising from 45 % of the card, as Figma's „Pás hero (plný)“
  const bandTop = (71 / 158) * height;
  parts.push(
    `<defs><linearGradient id="band" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="${HERO}" stop-opacity="0"/>` +
      `<stop offset="0.45" stop-color="${HERO}" stop-opacity="0.92"/>` +
      `<stop offset="1" stop-color="${HERO}" stop-opacity="1"/>` +
      `</linearGradient></defs>`,
    `<rect x="0" y="${r(bandTop)}" width="${width}" height="${r(height - bandTop)}" fill="url(#band)"/>`,
  );

  // „Chybí 1“, top left
  const chipHeight = 23 * S;
  const chipSize = 13 * S;
  if (facts.chip) {
    const textW = textWidth(faces.body, facts.chip, chipSize);
    const padX = 10 * S;
    parts.push(
      pill({ x: PAD, y: PAD, height: chipHeight, fill: LIME })(
        textW + 2 * padX,
      ),
    );
    parts.push(
      `<path fill="${ON_LIME}" d="${textPathData(faces.body, facts.chip, chipSize, PAD + padX, baselineIn(faces.body, chipSize, PAD, chipHeight))}"/>`,
    );
  }

  // the HobbyHub pill, top right: the mark and the word on the band's green
  const logoHeight = 20 * S;
  const markSize = 16 * S;
  const logoSize = (80 / 7) * S; // Figma's 11.43 px
  const logoPad = 8 * S;
  const logoGap = 5 * S;
  const wordW = textWidth(faces.logo, 'HobbyHub', logoSize);
  const logoW = logoPad + markSize + logoGap + wordW + logoPad;
  const logoX = width - PAD - logoW;
  parts.push(pill({ x: logoX, y: PAD, height: logoHeight, fill: HERO })(logoW));
  parts.push(
    logoMark(logoX + logoPad, PAD + (logoHeight - markSize) / 2, markSize),
  );
  parts.push(
    `<path fill="${ON_HERO}" d="${textPathData(faces.logo, 'HobbyHub', logoSize, logoX + logoPad + markSize + logoGap, baselineIn(faces.logo, logoSize, PAD, logoHeight))}"/>`,
  );

  // the title and the line, bottom left, one line each, cut with „…“
  const textMax = width - 2 * PAD;
  const titleSize = 17 * S;
  const titleTop = 104 * S;
  const title = fitText(faces.title, facts.title, titleSize, textMax);
  parts.push(
    `<path fill="${ON_HERO}" d="${textPathData(faces.title, title, titleSize, PAD, baselineIn(faces.title, titleSize, titleTop, 22 * S))}"/>`,
  );
  const lineSize = 13 * S;
  const lineTop = 130 * S;
  const line = fitText(faces.body, facts.line, lineSize, textMax);
  parts.push(
    `<path fill="${ON_HERO_MUTED}" d="${textPathData(faces.body, line, lineSize, PAD, baselineIn(faces.body, lineSize, lineTop, 16 * S))}"/>`,
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join('')}</svg>`;
}
