import { ROUTES } from "@/app/routes"
import { PRAGUE_TZ } from "@/lib/time"

import type { HistoryItem, HistoryParams } from "@/features/admin/api/historyApi"
import { countLabel, INTERVENTION_LABELS, type BadgeTone } from "@/features/admin/lib/directory"
import type { ReportQueueSearch } from "@/features/admin/lib/reportQueue"

/**
 * Historie zásahů (#71, Figma S-01h, S-01hd): what the address says and how a row reads. In
 * Czech in the URL (`/sprava?stav=historie&filtr=vracene&obdobi=30-dni&q=…`).
 */

export const HISTORY_CHIPS = [
  { value: "vse", filter: "all", label: "Vše" },
  { value: "akce", filter: "event", label: "Akce" },
  { value: "skupiny", filter: "group", label: "Skupiny" },
  { value: "uzivatele", filter: "user", label: "Uživatelé" },
  { value: "hodnoceni", filter: "rating", label: "Hodnocení" },
  { value: "zamitnuti", filter: "dismissed", label: "Zamítnutí" },
  { value: "vracene", filter: "reverted", label: "Vrácené" },
] as const satisfies readonly { value: string; filter: HistoryParams["filter"]; label: string }[]

export const HISTORY_PERIODS = [
  { value: "vse", period: "all", label: "Celé období" },
  { value: "7-dni", period: "7d", label: "Posledních 7 dní" },
  { value: "30-dni", period: "30d", label: "Posledních 30 dní" },
  { value: "90-dni", period: "90d", label: "Posledních 90 dní" },
] as const satisfies readonly { value: string; period: HistoryParams["period"]; label: string }[]

/** What the API is asked for: the URL's chips, the first of each when there is none. */
export const historyParams = (search: ReportQueueSearch): HistoryParams => ({
  filter: (HISTORY_CHIPS.find((chip) => chip.value === search.filtr) ?? HISTORY_CHIPS[0]).filter,
  period: (HISTORY_PERIODS.find((item) => item.value === search.obdobi) ?? HISTORY_PERIODS[0])
    .period,
  q: search.q ?? "",
  page: search.strana ?? 1,
})

const TARGET_KINDS: Record<string, string> = {
  event: "Akce",
  group: "Skupina",
  user: "Uživatel",
  rating: "Hodnocení",
  participant_rating: "Hodnocení účastníka",
}

export const targetKindLabel = (targetType: string): string =>
  TARGET_KINDS[targetType] ?? targetType

export const actionLabel = (type: string): string => INTERVENTION_LABELS[type] ?? type

const historyTime = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

/** „3. 12. 16:40“ */
export const historyTimeLabel = (value: Date): string => historyTime.format(value).replace(",", "")

/** „Platí“, or „Vráceno 20. 11. 18:06“ (Figma S-01hd). */
export const historyStatus = (
  item: Pick<HistoryItem, "revertedAt">,
): { label: string; tone: BadgeTone } =>
  item.revertedAt
    ? { label: `Vráceno ${historyTimeLabel(item.revertedAt)}`, tone: "quiet" }
    : { label: "Platí", tone: "outline" }

/** „2 nahlášení“, „–“ without any (the desktop column). */
export const reportCountCell = (count: number): string => (count > 0 ? String(count) : "–")

/** A card's last line on a phone: „3. 12. 16:40 · Hana Kovářová · 1 nahlášení“. */
export const historyMetaLine = (item: Pick<HistoryItem, "at" | "by" | "reportCount">): string =>
  [
    historyTimeLabel(item.at),
    item.by.name,
    item.reportCount > 0
      ? countLabel(item.reportCount, ["nahlášení", "nahlášení", "nahlášení"])
      : "bez nahlášení",
  ].join(" · ")

export function targetLink(item: Pick<HistoryItem, "targetType" | "targetId" | "target">) {
  if (item.target.label === null) return null
  switch (item.targetType) {
    case "event":
      return { to: ROUTES.eventDetail, params: { eventId: item.targetId } } as const
    case "user":
      return { to: ROUTES.userProfile, params: { userId: item.targetId } } as const
    case "group":
      return { to: ROUTES.groupDetail, params: { groupId: item.targetId } } as const
    default:
      // a rating: its event
      return item.target.eventId
        ? ({ to: ROUTES.eventDetail, params: { eventId: item.target.eventId } } as const)
        : null
  }
}

/**
 * What „Vrátit“ does, in the confirmation (#71): a block back means the person is back, and
 * the events it only deactivated with them; cancelled ones stay cancelled.
 */
export function revertConsequence(item: Pick<HistoryItem, "type" | "target">): string {
  const name = item.target.label ?? ""
  switch (item.type) {
    case "block_user":
      return `${name} se zase přihlásí a profil uvidí ostatní. Akce, které blokace jen deaktivovala, se znovu zveřejní; zrušené zůstanou zrušené.`
    case "hide_event":
      return `Akce ${name} bude zase veřejná ve výpisu, na mapě i na úvodní stránce.`
    case "hide_group":
      return `Skupina ${name} bude zase k nalezení a její akce, které deaktivace skryla, se znovu zveřejní.`
    case "delete_rating":
      return "Hodnocení se vrátí na akci, do profilu i do průměrů."
    default:
      return ""
  }
}
