import { PRAGUE_TZ } from "./time"

const dayFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
  year: "numeric",
})

function dayParts(date: Date): { day: string; month: string; year: string } {
  const parts = dayFormat.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ""
  return { day: get("day"), month: get("month"), year: get("year") }
}

/** „25. 10.“: when a running topping or promotion ends, Prague time. It is days ahead: no year. */
export function placementEndDay(date: Date): string {
  const { day, month } = dayParts(date)
  return `${day}. ${month}.`
}

const weekdayFormat = new Intl.DateTimeFormat("cs-CZ", { timeZone: PRAGUE_TZ, weekday: "short" })

/** „so 24. 10.“: the same day with its weekday, where a row has room for it. */
export function placementEndWeekday(date: Date): string {
  return `${weekdayFormat.format(date)} ${placementEndDay(date)}`
}

/**
 * When an ended topping or promotion ran, Prague time: „9.–12. 10.“, „30. 9. – 2. 10.“, one day
 * „9. 10.“. The year only when it isn't this one: the overview goes years back.
 */
export function placementRange(startsAt: Date, endsAt: Date, now: Date): string {
  const start = dayParts(startsAt)
  const end = dayParts(endsAt)
  const year = end.year === dayParts(now).year ? "" : ` ${end.year}`
  const isSameMonth = start.month === end.month && start.year === end.year
  if (isSameMonth && start.day === end.day) return `${end.day}. ${end.month}.${year}`
  // days of one month are one expression, so the dash stands without spaces
  const from = isSameMonth ? `${start.day}.–` : `${start.day}. ${start.month}. – `
  return `${from}${end.day}. ${end.month}.${year}`
}
