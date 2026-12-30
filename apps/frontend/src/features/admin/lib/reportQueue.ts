import { z } from "zod"

import { REPORT_REASON_LABELS } from "@/lib/reportReasons"
import { HOUR_MS, PRAGUE_TZ } from "@/lib/time"

import type {
  QueueParams,
  QueueSort,
  QueueStatus,
  QueueTarget,
  QueueType,
  ReportQueue,
} from "@/features/admin/api/reportQueueApi"
import {
  countLabel,
  eventDateLabel,
  eventOccupancy,
  INTERVENTION_LABELS,
  shortDateLabel,
} from "@/features/admin/lib/directory"

/**
 * Nahlášení (#71, Figma S-01d): what the address says and how a row reads. In Czech in the URL
 * (`/sprava?stav=vyrizena&typ=akce`), like Akce a lidé.
 */

export const STATUS_CHIPS = [
  { value: "otevrena", status: "open", label: "Otevřená" },
  { value: "vyrizena", status: "resolved", label: "Vyřízená" },
  { value: "zamitnuta", status: "rejected", label: "Zamítnutá" },
] as const satisfies readonly { value: string; status: QueueStatus; label: string }[]

export const TYPE_CHIPS = [
  { value: "vse", type: "all", label: "Vše" },
  { value: "akce", type: "event", label: "Akce" },
  { value: "skupiny", type: "group", label: "Skupiny" },
  { value: "uzivatele", type: "user", label: "Uživatelé" },
  { value: "hodnoceni", type: "rating", label: "Hodnocení" },
] as const satisfies readonly { value: string; type: QueueType; label: string }[]

export const SORTS = [
  { value: "nejstarsi", sort: "oldest", label: "Nejstarší první" },
  { value: "nejnovejsi", sort: "newest", label: "Nejnovější první" },
  { value: "nejvic", sort: "most", label: "Nejvíc nahlášení" },
] as const satisfies readonly { value: string; sort: QueueSort; label: string }[]

/**
 * /sprava: the chips, the order, the page and the expanded row (`event:…`); `stav=historie` is
 * the history of interventions with its own chip, period and search (#71, Figma S-01h).
 */
export const reportQueueSearchSchema = z.object({
  stav: z.enum(["otevrena", "vyrizena", "zamitnuta", "historie"]).optional().catch(undefined),
  typ: z.enum(["vse", "akce", "skupiny", "uzivatele", "hodnoceni"]).optional().catch(undefined),
  razeni: z.enum(["nejstarsi", "nejnovejsi", "nejvic"]).optional().catch(undefined),
  strana: z.coerce.number().int().min(1).optional().catch(undefined),
  otevreny: z.string().optional().catch(undefined),
  filtr: z
    .enum(["akce", "skupiny", "uzivatele", "hodnoceni", "zamitnuti", "vracene"])
    .optional()
    .catch(undefined),
  obdobi: z.enum(["7-dni", "30-dni", "90-dni"]).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
})
export type ReportQueueSearch = z.infer<typeof reportQueueSearchSchema>

/** What the API is asked for: the URL's chips, the first of each when there is none. */
export const queueParams = (search: ReportQueueSearch): QueueParams => ({
  status: (STATUS_CHIPS.find((chip) => chip.value === search.stav) ?? STATUS_CHIPS[0]).status,
  type: (TYPE_CHIPS.find((chip) => chip.value === search.typ) ?? TYPE_CHIPS[0]).type,
  sort: (SORTS.find((item) => item.value === search.razeni) ?? SORTS[0]).sort,
  page: search.strana ?? 1,
})

const reportDate = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

/** When someone reported it: „1. 12. 19:12“. */
export const reportDateLabel = (value: Date): string => reportDate.format(value).replace(",", "")

/** A target's key in the URL and in the selection. */
export const targetKeyOf = (target: Pick<QueueTarget, "targetType" | "targetId">) =>
  `${target.targetType}:${target.targetId}`

export const TYPE_LABELS: Record<QueueTarget["targetType"], string> = {
  event: "Akce",
  user: "Uživatel",
  group: "Skupina",
  rating: "Hodnocení",
  participant_rating: "Hodnocení",
}

export const reasonLabel = (reason: string): string =>
  reason === "fraud"
    ? REPORT_REASON_LABELS.spam
    : (REPORT_REASON_LABELS[reason as keyof typeof REPORT_REASON_LABELS] ?? reason)

/** „Spam nebo podvod 2× · Něco jiného“ */
export const reasonsLabel = (reasons: QueueTarget["reasons"]): string =>
  reasons
    .map(({ reason, count }) => `${reasonLabel(reason)}${count > 1 ? ` ${count}×` : ""}`)
    .join(" · ")

/** „Pavla V.“: the first name and the initial of the last; a single name stays whole. */
const shortName = (name: string): string => {
  const words = name.trim().split(/\s+/)
  const last = words.length > 1 ? words[words.length - 1] : undefined
  return last ? `${words[0]} ${last[0]}.` : name
}

/** „Pavla V., Jiří K., Hana P.“, „… a 2 další“ past three. */
export const reportersLabel = (reports: QueueTarget["reports"]): string => {
  const names = [...new Map(reports.map((r) => [r.reporter.id, r.reporter.name])).values()]
  const shown = names.slice(0, 3).map(shortName).join(", ")
  return names.length > 3 ? `${shown} a ${names.length - 3} další` : shown
}

/** How long it waits: „5 h“ under a day, then „1 den“, „2 dny“, „5 dní“. */
export const waitLabel = (since: Date, now: Date): string => {
  const hours = Math.max(0, Math.floor((now.getTime() - since.getTime()) / HOUR_MS))
  if (hours < 24) return `${Math.max(1, hours)} h`
  return countLabel(Math.floor(hours / 24), ["den", "dny", "dní"])
}

/** The band: „9 otevřených nahlášení na 6 cílech · nejstarší čeká 4 dny“. */
export const bandLine = (open: ReportQueue["open"], now: Date): string => {
  if (open.reports === 0) return "Nic nečeká. Co lidé nahlásí, objeví se tady."
  const line = `${countLabel(open.reports, [
    "otevřené nahlášení",
    "otevřená nahlášení",
    "otevřených nahlášení",
  ])} na ${countLabel(open.targets, ["cíli", "cílech", "cílech"])}`
  return open.oldestAt ? `${line} · nejstarší čeká ${waitLabel(open.oldestAt, now)}` : line
}

/** „so 6. 12. 9:00 · Praha 7 · 3 z 20“ */
export const eventContextLine = (context: Extract<QueueTarget["context"], { kind: "event" }>) =>
  [eventDateLabel(context.startsAt), context.locality, eventOccupancy(context)].join(" · ")

const PERSON: Record<NonNullable<QueueTarget["responsible"]>["role"], string> = {
  organizer: "organizátora",
  admin: "správce",
  author: "autora",
  self: "uživatele",
}

/** „Zablokovat organizátora“, „Zablokovat správce“, „Zablokovat autora“, „Zablokovat uživatele“. */
export const blockLabel = (role: NonNullable<QueueTarget["responsible"]>["role"]) =>
  `Zablokovat ${PERSON[role]}`

/** „Dřív: žádný zásah“, „Dřív: deaktivace akce 3. 12.“, „Dřív: blokace organizátora 3. 12. (vráceno)“. */
export const earlierLabel = (target: Pick<QueueTarget, "earlier" | "responsible">): string => {
  const { earlier } = target
  if (!earlier) return "Dřív: žádný zásah"
  const kind =
    earlier.isOnPerson && target.responsible
      ? `blokace ${PERSON[target.responsible.role]}`
      : (INTERVENTION_LABELS[earlier.type] ?? earlier.type).toLowerCase()
  return `Dřív: ${kind} ${shortDateLabel(earlier.at)}${earlier.revertedAt ? " (vráceno)" : ""}`
}
