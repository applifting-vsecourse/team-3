const PRAGUE = 'Europe/Prague';

const dayOf = new Intl.DateTimeFormat('cs-CZ', {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  timeZone: PRAGUE,
});
// the year left out, as the app's cards and share images write the start
const shortDayOf = new Intl.DateTimeFormat('cs-CZ', {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
  timeZone: PRAGUE,
});
const timeOf = new Intl.DateTimeFormat('cs-CZ', {
  hour: 'numeric', // „6:30“, as the app writes it (ČSN 01 6910, QA-A020)
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: PRAGUE,
});
// sortable, to tell whether two moments fall on the same day in Prague
const dayKey = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: PRAGUE,
});

/** „so 24. 10. 2026 v 18:00“, in Prague time whatever the server's zone is. */
export const formatWhen = (date: Date): string =>
  `${dayOf.format(date)} v ${timeOf.format(date)}`;

/** The start, and the end when there is one: only the time if it is the same day. */
export const formatRange = (startsAt: Date, endsAt: Date | null): string => {
  if (!endsAt) return formatWhen(startsAt);
  const sameDay = dayKey.format(startsAt) === dayKey.format(endsAt);
  return `${formatWhen(startsAt)} až ${sameDay ? timeOf.format(endsAt) : formatWhen(endsAt)}`;
};

/**
 * „So 5. 12. · 17:00“, the start as the app's cards and share images write it, in Prague time:
 * for a line where the year goes without saying, like an event link's preview (#511).
 */
export const formatShortStart = (date: Date): string => {
  const day = shortDayOf.format(date);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${timeOf.format(date)}`;
};

/** „so 5. 12. v 17:00“: the start without the year, in Prague time, inside a sentence (#104). */
export const formatShortWhen = (date: Date): string =>
  `${shortDayOf.format(date)} v ${timeOf.format(date)}`;
