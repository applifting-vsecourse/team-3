/**
 * The link preview of `/pozvanka-do-skupiny/:code` (#352): what WhatsApp, Messenger, iMessage and
 * the like show when an admin shares the group's invite. Built like the friend's invite (#475)
 * and an event's link (#511): crawlers run no JavaScript, so nginx sends them here, and a person
 * who lands here goes on to the SPA by the meta refresh or the link. No script, nothing for a
 * CSP to allow.
 *
 * Only what the group's public page shows anyway (name, activity, locality, member count, photo).
 * Any code that leads nowhere — unknown, replaced, revoked, expired, a deactivated group — gets
 * the same generic page, so the preview tells nothing the public lookup doesn't.
 */
import { eventPreviewImage } from '@/modules/event/domain/event-link-preview';
import type { GroupDetail } from '@/modules/group/domain/group';
import { GROUP_INVITE_CODE_PATTERN } from '@/modules/group/domain/invite';
import { escapeHtml } from '@/shared/text/escape-html';

export const GROUP_INVITE_PREVIEW_GENERIC_TITLE =
  'Pozvánka do skupiny na HobbyHubu';
export const GROUP_INVITE_PREVIEW_GENERIC_DESCRIPTION =
  'Najdi akce a lidi na koníčky ve svém okolí.';

export type GroupInvitePreviewFacts = Pick<
  GroupDetail,
  'name' | 'activity' | 'locality' | 'memberCount' | 'imageKey'
>;

const membersOf = (count: number): string =>
  count === 1
    ? '1 člen'
    : count >= 2 && count <= 4
      ? `${count} členové`
      : `${count} členů`;

/**
 * „Florbal · Praha 9 · 5 členů. Přes odkaz se přidáš bez schvalování.“ A personal invite by
 * e-mail (#631) lets in only the account with that address, so a forwarded one promises no more
 * than that (QA-A076).
 */
export const groupInvitePreviewDescription = (
  group: GroupInvitePreviewFacts,
  kind: 'link' | 'email' = 'link',
): string =>
  `${group.activity.name} · ${group.locality.name} · ${membersOf(group.memberCount)}. ${
    kind === 'email'
      ? 'Osobní pozvánka, platí pro účet s e-mailem, na který přišla.'
      : 'Přes odkaz se přidáš bez schvalování.'
  }`;

export type GroupInvitePreviewInput = {
  code: string;
  /** The group the code leads to, or null when it leads nowhere. */
  group: GroupInvitePreviewFacts | null;
  /** A shared link or a personal invite by e-mail (#631); a link when not known. */
  kind?: 'link' | 'email';
  /** The configured origin, never the request's Host. */
  frontendUrl: string;
};

export const groupInvitePreviewHtml = ({
  code,
  group,
  kind = 'link',
  frontendUrl,
}: GroupInvitePreviewInput): string => {
  // a malformed code never goes back into the page: it leads to the groups instead
  const isWellFormed = GROUP_INVITE_CODE_PATTERN.test(code);
  const shown = isWellFormed ? group : null;
  // og:url is the invite link itself; nginx sends a crawler that comes there back here, whose
  // og:url is the same, so the chain ends (as #475)
  const canonical = new URL(
    isWellFormed ? `/pozvanka-do-skupiny/${code}` : '/skupiny',
    frontendUrl,
  ).toString();
  // `z=nahled`: nginx never sends a person back here — no loop, also for Viber's browser
  const target = isWellFormed
    ? new URL(`/pozvanka-do-skupiny/${code}?z=nahled`, frontendUrl).toString()
    : canonical;
  // the group's upload (#77), the activity's photo, or the site's picture — as an event's card
  const image = eventPreviewImage(
    shown
      ? {
          title: shown.name,
          imageKey: shown.imageKey,
          activity: shown.activity,
        }
      : null,
    frontendUrl,
  );
  const title = escapeHtml(
    shown
      ? `Pozvánka do skupiny ${shown.name}`
      : GROUP_INVITE_PREVIEW_GENERIC_TITLE,
  );
  const description = escapeHtml(
    shown
      ? groupInvitePreviewDescription(shown, kind)
      : GROUP_INVITE_PREVIEW_GENERIC_DESCRIPTION,
  );
  return previewPage({ title, description, canonical, target, image });
};

/** The Open Graph page with a meta refresh to the SPA; title and description already escaped. */
const previewPage = ({
  title,
  description,
  canonical,
  target,
  image,
}: {
  title: string;
  description: string;
  canonical: string;
  target: string;
  image: ReturnType<typeof eventPreviewImage>;
}): string => {
  const imageUrl = escapeHtml(image.url);
  const imageSize = image.size
    ? `
    <meta property="og:image:width" content="${image.size.width}" />
    <meta property="og:image:height" content="${image.size.height}" />`
    : '';
  const to = escapeHtml(target);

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

export type GroupPagePreviewInput = {
  id: string;
  /** The active group, or null for an unknown or deactivated one. */
  group: GroupInvitePreviewFacts | null;
  frontendUrl: string;
};

export const GROUP_PAGE_PREVIEW_GENERIC_TITLE = 'Skupiny na HobbyHubu';

/** „Florbal · Praha 9 · 5 členů“: what the group's public page says first. */
export const groupPagePreviewDescription = (
  group: GroupInvitePreviewFacts,
): string =>
  `${group.activity.name} · ${group.locality.name} · ${membersOf(group.memberCount)}`;

/**
 * The link preview of a group's page `/skupiny/:id` (QA-A018): shared from „Sdílet stránku
 * skupiny“ it named nothing but the site, so nobody knew which group it was (Meetup, Strava
 * clubs: name, sport, members, photo). The same page as the invite's, without the invite's
 * promise of joining without approval. An unknown or deactivated group gets the generic one.
 */
export const groupPagePreviewHtml = ({
  id,
  group,
  frontendUrl,
}: GroupPagePreviewInput): string => {
  const isWellFormed = /^[0-9a-z-]{20,40}$/.test(id);
  const shown = isWellFormed ? group : null;
  const canonical = new URL(
    shown ? `/skupiny/${id}` : '/skupiny',
    frontendUrl,
  ).toString();
  const target = shown
    ? new URL(`/skupiny/${id}?z=nahled`, frontendUrl).toString()
    : canonical;
  const image = eventPreviewImage(
    shown
      ? {
          title: shown.name,
          imageKey: shown.imageKey,
          activity: shown.activity,
        }
      : null,
    frontendUrl,
  );
  return previewPage({
    title: escapeHtml(shown ? shown.name : GROUP_PAGE_PREVIEW_GENERIC_TITLE),
    description: escapeHtml(
      shown
        ? groupPagePreviewDescription(shown)
        : GROUP_INVITE_PREVIEW_GENERIC_DESCRIPTION,
    ),
    canonical,
    target,
    image,
  });
};
