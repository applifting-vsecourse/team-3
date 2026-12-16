import { DAY_MS, PRAGUE_TZ } from "@/lib/time"

import type { AdminStats } from "@/features/admin/api/statsApi"
import { countLabel } from "@/features/admin/lib/directory"

/** „1,4 dne“, „3 dny“, „5 dní“ (Figma S-03); under a day in hours, „bez dat“ without any. */
export function resolutionLabel(averageHours: number | null): string {
  if (averageHours === null) return "–"
  if (averageHours < 24) {
    const hours = Math.max(1, Math.round(averageHours))
    return countLabel(hours, ["hodina", "hodiny", "hodin"])
  }
  const days = Math.round((averageHours / 24) * 10) / 10
  // a decimal number takes „dne“ in Czech: „1,4 dne“
  if (!Number.isInteger(days)) return `${days.toLocaleString("cs-CZ")} dne`
  return countLabel(days, ["den", "dny", "dní"])
}

/** „+12 % proti minulému týdnu“; nothing to compare against last week: none. */
export function weekChangeLabel({ count, lastWeek }: AdminStats["eventsThisWeek"]): string | null {
  if (lastWeek === 0) return null
  const change = Math.round(((count - lastWeek) / lastWeek) * 100)
  const sign = change > 0 ? "+" : change < 0 ? "−" : "±"
  return `${sign}${Math.abs(change)} % proti minulému týdnu`
}

/** „na 6 cílech · nejstarší 4 dny“ (Figma S-03). */
export function openReportsLine(
  { targets, oldestAt }: AdminStats["openReports"],
  now: Date,
): string {
  if (targets === 0) return "nic nečeká"
  const parts = [targets === 1 ? "na 1 cíli" : `na ${targets} cílech`]
  if (oldestAt) {
    const days = Math.floor((now.getTime() - oldestAt.getTime()) / DAY_MS)
    parts.push(days < 1 ? "nejstarší dnes" : `nejstarší ${countLabel(days, ["den", "dny", "dní"])}`)
  }
  return parts.join(" · ")
}

/** „od 39 organizátorů a 6 skupin“: a group's event counts to the group. */
export function newEventsLine({ organizers, groups }: AdminStats["newEvents"]): string {
  const people = `${organizers} ${organizers === 1 ? "organizátora" : "organizátorů"}`
  if (groups === 0) return `od ${people}`
  return `od ${people} a ${groups} ${groups === 1 ? "skupiny" : "skupin"}`
}

/** „189 celkem · zablokováno: 1“ – not „1 zablokovaný“: the app knows no gender (DESIGN.md › Copy). */
export function usersLine({ total, blocked }: AdminStats["newUsers"]): string {
  return [`${total} celkem`, blocked > 0 ? `zablokováno: ${blocked}` : null]
    .filter(Boolean)
    .join(" · ")
}

/** „6 deaktivací · 3 blokace · 5 zamítnutí“, only the kinds there were. */
export function decisionsLine(d: AdminStats["decisions"]): string {
  return [
    d.deactivations > 0
      ? countLabel(d.deactivations, ["deaktivace", "deaktivace", "deaktivací"])
      : null,
    d.blocks > 0 ? countLabel(d.blocks, ["blokace", "blokace", "blokací"]) : null,
    d.deletedRatings > 0
      ? countLabel(d.deletedRatings, [
          "smazané hodnocení",
          "smazaná hodnocení",
          "smazaných hodnocení",
        ])
      : null,
    d.dismissals > 0 ? countLabel(d.dismissals, ["zamítnutí", "zamítnutí", "zamítnutí"]) : null,
  ]
    .filter(Boolean)
    .join(" · ")
}

/** „7 % zásahů“: how many of the 30 days' interventions were reverted. */
export const percentOf = (part: number, total: number): number | null =>
  total === 0 ? null : Math.round((part / total) * 100)

const pragueDayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "numeric",
  timeZone: PRAGUE_TZ,
})

/** „13.10.“ under a week's bar (Figma S-03): its Monday, in Prague. */
export function weekLabel(weekStart: Date): string {
  const parts = pragueDayMonth.formatToParts(weekStart)
  const part = (type: "day" | "month") => parts.find((p) => p.type === type)?.value ?? ""
  return `${part("day")}.${part("month")}.`
}
