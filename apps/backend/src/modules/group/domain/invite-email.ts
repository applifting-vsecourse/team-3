import type { EventNotificationEmailProps } from '@/core/email/templates/event-notification';
import { formatWhen } from '@/modules/notification/domain/format-when';

/**
 * The personal invite by e-mail (#352 [návrh], team 5. 12.): its own link, used once and only by
 * an account on this address, so a forwarded e-mail lets nobody else in. Someone without an
 * account signs up with this address on the way and comes back to it. The recipient may be
 * nobody the app knows, so the admin goes by the nickname (#346) and there is no „Nastavení
 * e-mailů“: no account to set anything on.
 */
export type GroupInviteEmailInput = {
  inviterNickname: string;
  groupName: string;
  activityName: string;
  localityName: string;
  url: string;
  expiresAt: Date;
};

export function composeGroupInviteEmail(input: GroupInviteEmailInput): {
  subject: string;
  email: EventNotificationEmailProps;
} {
  const lead = `${input.inviterNickname} tě zve do skupiny ${input.groupName} na HobbyHubu`;
  return {
    subject: `${input.inviterNickname} tě zve do skupiny ${input.groupName}`,
    email: {
      preview: `${lead}.`,
      heading: `Pozvánka do skupiny ${input.groupName}`,
      paragraphs: [
        `${lead}.`,
        'Přes odkaz se přidáš rovnou, bez schvalování. Pozvánka platí jen pro tuhle e-mailovou adresu: přihlas se účtem na ni, nebo se s ní zaregistruj.',
        'Jestli pozvánku nečekáš, e-mail klidně ignoruj.',
      ],
      details: [
        { label: 'Aktivita', value: input.activityName },
        { label: 'Lokalita', value: input.localityName },
        { label: 'Pozvánka platí do', value: formatWhen(input.expiresAt) },
      ],
      quote: null,
      action: { label: 'Přidat se do skupiny', url: input.url },
    },
  };
}
