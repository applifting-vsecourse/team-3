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
  text: period.endsWith('-12')
    ? `Tvůj prosinec v kostce je tady. Projdi si i rok ${period.slice(0, 4)}.`
    : `Tvůj ${recapMonthName(period)} v kostce je tady.`,
});

const plural = (count: number, forms: [string, string, string]): string =>
  `${count} ${count === 1 ? forms[0] : count >= 2 && count <= 4 ? forms[1] : forms[2]}`;

type EmailRecap = Pick<
  Recap,
  | 'period'
  | 'isNewcomer'
  | 'numbers'
  | 'crew'
  | 'missed'
  | 'organizing'
  | 'next'
>;

/** Null when there is nothing to say; the tips are promised only when there are some. */
function paragraphOf(recap: EmailRecap): string | null {
  const { numbers, missed, organizing, next, isNewcomer } = recap;
  if (numbers.events > 0 || organizing) {
    return 'Kde to žilo, s kým a kam vyrazit dál. Všechno na pár kartách.';
  }
  const tips = next.length > 0 ? ' Vybrali jsme ti, kam vyrazit teď.' : '';
  if (isNewcomer) {
    return (
      tips &&
      `Tvůj první měsíc teprve vzniká. Stačí jedna akce a příště tu bude tvůj příběh.${tips}`
    );
  }
  if (missed.count === 0) return null;
  const happened =
    missed.count === 1 ? 'konala' : missed.count <= 4 ? 'konaly' : 'konalo';
  return `Gauč tentokrát vyhrál. V okolí se přitom ${happened} ${plural(missed.count, ['akce', 'akce', 'akcí'])}.${tips}`;
}

/**
 * The e-mail, or null when there is nothing to say: whoever went nowhere hears only of what
 * they could have been at, a newcomer of where to start, and with nothing near the upozornění
 * in the app is enough.
 */
export function composeRecapEmail(
  recap: EmailRecap,
  frontendUrl: string,
): { subject: string; email: EventNotificationEmailProps } | null {
  const month = recapMonthName(recap.period);
  const { numbers, crew, organizing } = recap;
  const paragraph = paragraphOf(recap);
  if (!paragraph) return null;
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
  return {
    subject: `Tvůj ${month} v kostce`,
    email: {
      preview: paragraph,
      heading: `Tvůj ${month} v kostce`,
      paragraphs: recap.period.endsWith('-12')
        ? [
            paragraph,
            `V přehledu „Měsíce a roky“ najdeš i rok ${recap.period.slice(0, 4)} v kostce.`,
          ]
        : [paragraph],
      details,
      quote: null,
      action: {
        label: 'Otevřít přehled',
        url: new URL(`/mesic-v-kostce/${recap.period}`, frontendUrl).toString(),
      },
    },
  };
}
