import { z } from "zod"

import type { ModerationBadge } from "@/components/StatusBadge/StatusBadge"
import { occupancyCount } from "@/lib/occupancy"
import { PRAGUE_TZ } from "@/lib/time"

import type {
  AdminUserDetail,
  DirectoryEvent,
  DirectoryGroup,
  DirectoryUser,
  EventFilter,
  GroupFilter,
  Intervention,
  OpenReportsSummary,
  UserFilter,
} from "@/features/admin/api/directoryApi"

/**
 * „Akce a lidé“ (#353): what the address says and how a row reads. The filters are in Czech in
 * the URL (`?typ=lide&stav=zablokovani`), like the rest of the app.
 */

export const DIRECTORY_TYPES = ["akce", "skupiny", "lide"] as const
export type DirectoryType = (typeof DIRECTORY_TYPES)[number]

/** The chips of each list, in their order, with the API's filter behind each. */
export const EVENT_CHIPS = [
  { value: "vse", filter: "all", label: "Vše" },
  { value: "zverejnene", filter: "published", label: "Zveřejněné" },
  { value: "deaktivovane", filter: "hidden", label: "Deaktivované" },
  { value: "zrusene", filter: "cancelled", label: "Zrušené" },
  { value: "nahlasene", filter: "reported", label: "Nahlášené" },
] as const satisfies readonly { value: string; filter: EventFilter; label: string }[]

export const USER_CHIPS = [
  { value: "vsichni", filter: "all", label: "Všichni" },
  { value: "aktivni", filter: "active", label: "Aktivní" },
  { value: "zablokovani", filter: "blocked", label: "Zablokovaní" },
  { value: "s-nahlasenim", filter: "reported", label: "S nahlášením" },
  { value: "novi", filter: "new", label: "Noví za 7 dní" },
] as const satisfies readonly { value: string; filter: UserFilter; label: string }[]

export const GROUP_CHIPS = [
  { value: "vse", filter: "all", label: "Vše" },
  { value: "aktivni", filter: "active", label: "Aktivní" },
  { value: "neaktivni", filter: "inactive", label: "Neaktivní" },
  { value: "nahlasene", filter: "reported", label: "Nahlášené" },
] as const satisfies readonly { value: string; filter: GroupFilter; label: string }[]

/** /sprava/akce-a-lide: which list, its chip, the search, the page and the open row. */
export const directorySearchSchema = z.object({
  typ: z.enum(DIRECTORY_TYPES).catch("akce").default("akce"),
  stav: z.string().optional().catch(undefined),
  q: z.string().optional().catch(undefined),
  strana: z.coerce.number().int().min(1).optional().catch(undefined),
  /** The events' „Lokalita“: a locality's slug; a city includes its districts. */
  lokalita: z.string().optional().catch(undefined),
  /** The row whose panel is open: an event's or a user's id. */
  id: z.string().optional().catch(undefined),
})
export type DirectorySearch = z.infer<typeof directorySearchSchema>

/** The chip a list shows: the one in the URL when the list has it, else its first. */
export const chipOf = <Chip extends { value: string }>(
  chips: readonly Chip[],
  stav: string | undefined,
): Chip => chips.find((chip) => chip.value === stav) ?? chips[0]!

const dateTime = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  weekday: "short",
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
})
const date = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
  year: "numeric",
})
const shortDate = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
})

/** „ne 6. 12. 9:00“: the Intl parts without its comma. */
export const eventDateLabel = (value: Date): string => dateTime.format(value).replace(",", "")

export const dateLabel = (value: Date): string => date.format(value)

/** „26. 11.“ */
export const shortDateLabel = (value: Date): string => shortDate.format(value)

/** The reasons as a row says them, short. */
const REASON_SHORT: Record<string, string> = {
  spam: "spam",
  fraud: "spam",
  inappropriate: "nevhodný obsah",
  dangerous: "nebezpečné",
  other: "něco jiného",
}

/** „3 nahlášení: spam 2×“ – how many and the most frequent reason. */
export const reportsLabel = (reports: OpenReportsSummary): string => {
  const [top] = reports.reasons
  if (!top) return `${reports.count} nahlášení`
  const reason = REASON_SHORT[top.reason] ?? top.reason
  return `${reports.count} nahlášení: ${reason}${top.count > 1 ? ` ${top.count}×` : ""}`
}

/** „Deaktivace 26. 11. · Ondřej Vlk“; without who for an older block. */
export const interventionLabel = (kind: "Deaktivace" | "Blokace", by: Intervention): string =>
  [`${kind} ${shortDateLabel(by.at)}`, by.by?.name].filter(Boolean).join(" · ")

/** Why an event needs attention, or null: reports first, then what happened to it. */
export const eventAttention = (event: DirectoryEvent): string | null => {
  if (event.openReports) return reportsLabel(event.openReports)
  if (event.status === "hidden") {
    return event.hidden ? interventionLabel("Deaktivace", event.hidden) : "Deaktivováno"
  }
  // only the organizer cancels (the superadmin deactivates): Figma S-02d, the criterion of #353
  if (event.status === "cancelled") return "Zrušeno organizátorem"
  return null
}

/** „4 nahlášení na 3 cíle“: on the user and what they run. */
export const userAttention = (user: DirectoryUser): string | null => {
  if (user.attention) {
    const { reports, targets } = user.attention
    return targets > 1
      ? `${reports} nahlášení na ${countLabel(targets, ["cíl", "cíle", "cílů"])}`
      : `${reports} nahlášení`
  }
  if (user.blocked) return interventionLabel("Blokace", user.blocked)
  return null
}

/**
 * Figma S-02ud: „Nahlášení míří na akci a skupinu, které pořádá – rozhodneš u nich.“ What else of
 * the user's is reported besides the profile: a block resolves only what it takes down (review #698),
 * so these are decided where they are. Null when only the profile is reported, or nothing.
 */
export const answeredLine = (
  user: Pick<AdminUserDetail, "attention" | "runs" | "reports">,
): string | null => {
  if (!user.attention) return null
  const reported = user.runs.filter((run) => run.openReports > 0)
  const events = reported.filter((run) => run.type === "event").length
  const groups = reported.length - events
  const onRuns = reported.reduce((sum, run) => sum + run.openReports, 0)
  const onRatings = user.attention.reports - onRuns - user.reports.length
  const runs = [
    events === 0 ? null : events === 1 ? "akci" : countLabel(events, ["akci", "akce", "akcí"]),
    groups === 0
      ? null
      : groups === 1
        ? "skupinu"
        : countLabel(groups, ["skupinu", "skupiny", "skupin"]),
  ].filter(Boolean)
  const parts = [
    runs.length > 0 ? `${runs.join(" a ")}, které pořádá` : null,
    onRatings > 0 ? "hodnocení, která napsal(a)" : null,
  ].filter(Boolean)
  if (parts.length === 0) return null
  return `Nahlášení míří na ${parts.join(", a na ")} – rozhodneš u nich.`
}

/** „3 akce · 1 skupina“, „0 akcí“. */
export const userActivity = (user: Pick<DirectoryUser, "organizedEvents" | "adminGroups">) =>
  [
    countLabel(user.organizedEvents, ["akce", "akce", "akcí"]),
    user.adminGroups > 0
      ? `spravuje ${countLabel(user.adminGroups, ["skupinu", "skupiny", "skupin"])}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ")

/** Czech plural forms: 1, 2–4, 5+ (and 0). */
export const countLabel = (count: number, [one, few, many]: readonly [string, string, string]) =>
  `${count} ${count === 1 ? one : count >= 2 && count <= 4 ? few : many}`

/** „3 z 20“, „5 lidí“ without a maximum; the API already counts people off the app. */
export const eventOccupancy = (event: Pick<DirectoryEvent, "approvedCount" | "maxParticipants">) =>
  occupancyCount({
    approvedCount: event.approvedCount,
    offAppCount: 0,
    maxParticipants: event.maxParticipants,
  })

export type BadgeTone = ModerationBadge["tone"]

/** An event's state as the badge says it (Figma Badge/Stav). */
export const eventStatus = (
  status: DirectoryEvent["status"],
): { label: string; tone: BadgeTone } =>
  status === "published"
    ? { label: "Zveřejněná", tone: "outline" }
    : status === "hidden"
      ? { label: "Deaktivovaná", tone: "dark" }
      : { label: "Zrušená", tone: "dark" }

/** „Zablokováno“, not „Zablokovaný“: the app doesn't know anyone's gender (DESIGN.md › Copy). */
export const userStatus = (user: Pick<DirectoryUser, "blocked">) =>
  user.blocked
    ? { label: "Zablokováno", tone: "dark" as const }
    : { label: "Aktivní", tone: "outline" as const }

export const groupStatus = (status: DirectoryGroup["status"]) =>
  status === "active"
    ? { label: "Aktivní", tone: "outline" as const }
    : status === "hidden"
      ? // deactivated by the superadmin (#71), as an event's „Deaktivovaná“
        { label: "Deaktivovaná", tone: "dark" as const }
      : { label: "Neaktivní", tone: "dark" as const }

/** The history's kinds of intervention. */
export const INTERVENTION_LABELS: Record<string, string> = {
  hide_event: "Deaktivace akce",
  hide_group: "Deaktivace skupiny",
  block_user: "Blokace uživatele",
  delete_event: "Smazání akce",
  delete_rating: "Smazání hodnocení",
  dismiss_reports: "Zamítnutí nahlášení",
}
