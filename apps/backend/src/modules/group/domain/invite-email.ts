import type { EventNotificationEmailProps } from '@/core/email/templates/event-notification';
import { formatWhen } from '@/modules/notification/domain/format-when';

/**
 * The invite by e-mail (#352, #742): a one-time link like the one the admin copies, valid 7 days,
 * for whoever opens it with any account (PO 6. 12.); someone without one signs up on the way. The
 * recipient may be nobody the app knows, so the admin goes by the nickname (#346) and there is no
 * „Nastavení e-mailů“: no account to set anything on.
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
        'Přes odkaz se přidáš rovnou, bez schvalování. Když ještě nemáš účet, cestou se zaregistruješ. Odkaz jde použít jen jednou.',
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
