import type { EventNotificationEmailProps } from '@/core/email/templates/event-notification';
import {
  BLOCK_REASON_LABELS,
  type BlockReasonKind,
  type UpcomingChoice,
} from '@/modules/admin/domain/user-moderation';

/**
 * What participants of a cancelled event read as its reason (#71, „Zrušit“): who cancelled it,
 * not why the organizer was blocked – that is between them and the superadmin.
 */
export const BLOCK_CANCEL_REASON = 'Akci zrušil správce HobbyHubu.';

/**
 * The e-mail the blocked user gets (#71, Figma S-02b: „Důvod dostane e-mailem a zůstane
 * v historii“): that the account is blocked, why, and what became of their upcoming events.
 */
export const blockedEmail = (input: {
  reasonKind: BlockReasonKind;
  reason: string;
  upcoming: UpcomingChoice;
  upcomingCount: number;
  frontendUrl: string;
}): { subject: string; email: EventNotificationEmailProps } => {
  const paragraphs = [
    'Správce HobbyHubu zablokoval tvůj účet. Do aplikace se teď nepřihlásíš a tvůj profil ostatní neuvidí.',
  ];
  if (input.upcomingCount > 0) {
    paragraphs.push(
      input.upcoming === 'cancel'
        ? 'Tvoje nadcházející akce jsou zrušené a přihlášení dostali e-mail.'
        : 'Tvoje nadcházející akce jsou skryté, ostatní je nevidí.',
    );
  }
  return {
    subject: 'Tvůj účet na HobbyHubu je zablokovaný',
    email: {
      preview: 'Správce HobbyHubu zablokoval tvůj účet.',
      heading: 'Účet je zablokovaný',
      paragraphs,
      details: [],
      quote: {
        label: 'Důvod',
        text: `${BLOCK_REASON_LABELS[input.reasonKind]} – ${input.reason}`,
      },
      action: {
        label: 'Otevřít HobbyHub',
        url: new URL('/', input.frontendUrl).toString(),
      },
    },
  };
};
