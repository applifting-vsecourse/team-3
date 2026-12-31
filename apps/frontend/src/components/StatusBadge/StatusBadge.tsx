import { freeSpotsLabel, goingLabel } from "@/lib/occupancy"
import { cn } from "@/lib/utils"

export type CapacityStatus =
  | { kind: "missing"; missing: number }
  | { kind: "free"; freeSpots: number | null }
  | { kind: "full" }
  | { kind: "cancelled" }
  // a past event on its group's page (Figma A-08e)
  | { kind: "past" }
  // a past event that never reached its minimum (#61, Figma Status badge › Nekonalo se)
  | { kind: "not-held" }
  // started and not over yet (#272): nobody joins or leaves any more, so no occupancy
  | { kind: "in-progress" }

/**
 * The user's own place, in „Moje akce“ (C-01) and the detail's action: „Čeká na schválení“, or
 * „Jdu“ with whether the event happens (PO-06, #533) — `missing` to the minimum, 0 once reached;
 * without it just „Jdu“, where the occupancy is said beside it.
 */
export type ParticipationBadge = { kind: "going"; missing?: number } | { kind: "pending" }

/** No place yet: the user waits for one on a full event (PO-08, #547), „Čekám na místo“. */
export type WaitlistBadge = { kind: "waitlisted" }

/**
 * A state in Správa HobbyHubu (#353, Figma Badge/Stav › Obrys, Tmavý, Tichý): „Zveřejněná“,
 * „Deaktivovaná“, „Zablokováno“, „Správce HobbyHubu“ — the same pill, its words from the caller.
 */
export type ModerationBadge = {
  kind: "moderation"
  label: string
  tone: "outline" | "dark" | "quiet"
}

export type BadgeStatus = CapacityStatus | ParticipationBadge | WaitlistBadge | ModerationBadge

// Figma Status badge: every fill carries its own edge, so the badge keeps 3:1 against
// the card (DESIGN.md › Colour)
const STYLES: Record<Exclude<BadgeStatus["kind"], "moderation">, string> = {
  // the only highlighted state: the event can't happen without more people
  missing: "border-primary-edge bg-primary text-primary-foreground",
  free: "border-tile-border bg-secondary text-secondary-foreground",
  full: "border-control-border bg-badge-neutral text-badge-neutral-foreground",
  cancelled: "border-hero bg-hero text-on-hero",
  past: "border-control-border bg-badge-neutral text-badge-neutral-foreground",
  "not-held": "border-control-border bg-badge-neutral text-badge-neutral-foreground",
  "in-progress": "border-tile-border bg-secondary text-secondary-foreground",
  // Figma draws these as the Volná and Plno variants with their own label
  going: "border-tile-border bg-secondary text-secondary-foreground",
  pending: "border-control-border bg-badge-neutral text-badge-neutral-foreground",
  // no place yet, like a request: the neutral one (DESIGN.md › Status badge)
  waitlisted: "border-control-border bg-badge-neutral text-badge-neutral-foreground",
}

const MODERATION_TONES: Record<ModerationBadge["tone"], string> = {
  outline: "border-tile-border bg-secondary text-secondary-foreground",
  dark: "border-hero bg-hero text-on-hero",
  quiet: "border-control-border bg-badge-neutral text-badge-neutral-foreground",
}

const label = (status: BadgeStatus): string => {
  switch (status.kind) {
    case "missing":
      return `Chybí ${status.missing}`
    case "free":
      return freeSpotsLabel(status.freeSpots)
    case "full":
      return "Plno"
    case "cancelled":
      return "Zrušeno"
    case "past":
      return "Proběhlo"
    case "not-held":
      return "Nekonalo se"
    case "in-progress":
      return "Probíhá"
    case "going":
      return status.missing === undefined ? "Jdu" : goingLabel(status.missing)
    case "pending":
      return "Čeká na schválení"
    case "waitlisted":
      return "Čekám na místo"
    case "moderation":
      return status.label
  }
}

/** Occupancy of an event, or the user's place in it (Figma: Status badge, DESIGN.md › HobbyHub components). */
export function StatusBadge({ status, className }: { status: BadgeStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full border px-2 text-xs font-semibold whitespace-nowrap",
        status.kind === "moderation" ? MODERATION_TONES[status.tone] : STYLES[status.kind],
        className,
      )}
    >
      {label(status)}
    </span>
  )
}
