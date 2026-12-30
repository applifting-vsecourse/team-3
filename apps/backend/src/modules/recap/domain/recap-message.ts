import type { EventNotificationEmailProps } from '@/core/email/templates/event-notification';
import type { InAppMessage } from '@/modules/notification/domain/in-app';
import type { Recap } from '@/modules/recap/services/recap.service';

const monthName = new Intl.DateTimeFormat('cs-CZ', {
  month: 'long',
  timeZone: 'UTC',
});

/** „listopad“ for „2026-11“. */
export const recapMonthName = (period: string): string =>
  monthName.format(new Date(`${period}-01T12:00:00Z`));

/** The line in the centre; `targetId` is the month it opens, not a person. */
export const composeRecapInApp = (period: string): InAppMessage => ({
  type: 'month_recap',
  targetType: 'user',
  targetId: period,
  text: `Tvůj ${recapMonthName(period)} v kostce je tady.`,
});

const plural = (count: number, forms: [string, string, string]): string =>
  `${count} ${count === 1 ? forms[0] : count >= 2 && count <= 4 ? forms[1] : forms[2]}`;

/**
 * The e-mail, or null when there is nothing to say: whoever went nowhere hears only of what
 * they could have been at, and with nothing near the upozornění in the app is enough.
 */
export function composeRecapEmail(
  recap: Pick<Recap, 'period' | 'numbers' | 'crew' | 'missed' | 'organizing'>,
  frontendUrl: string,
): { subject: string; email: EventNotificationEmailProps } | null {
  const month = recapMonthName(recap.period);
  const { numbers, crew, missed, organizing } = recap;
  const wasActive = numbers.events > 0 || (organizing?.held ?? 0) > 0;
  if (!wasActive && missed.count === 0) return null;
  const met = crew.friends.length + crew.others;
  const details = [
    ...(numbers.events > 0
      ? [
          {
            label: 'Tvoje účast',
            value: plural(numbers.events, ['akce', 'akce', 'akcí']),
          },
        ]
      : []),
    ...(met > 0
      ? [
          {
            label: 'S kým',
            value: plural(met, ['člověk', 'lidé', 'lidí']),
          },
        ]
      : []),
    ...(organizing && organizing.held > 0
      ? [
          {
            label: 'Tvoje akce, které se konaly',
            value: String(organizing.held),
          },
        ]
      : []),
  ];
  const paragraph = wasActive
    ? 'Podívej se, co o tobě měsíc prozradil a kam můžeš vyrazit dál.'
    : `Gauč tentokrát vyhrál. Akcí podle tvého gusta se přitom v okolí konalo ${missed.count}. Vybrali jsme ti, kam vyrazit teď.`;
  return {
    subject: `Tvůj ${month} v kostce`,
    email: {
      preview: paragraph,
      heading: `Tvůj ${month} v kostce`,
      paragraphs: [paragraph],
      details,
      quote: null,
      action: {
        label: 'Otevřít přehled',
        url: new URL(`/mesic-v-kostce/${recap.period}`, frontendUrl).toString(),
      },
    },
  };
}
