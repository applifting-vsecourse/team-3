import {
  Check,
  Clock,
  Flag,
  Lock,
  Settings2,
  Sparkles,
  TrendingUp,
  type LucideIcon,
} from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * What a card says besides the entity's public state (QA-05, QA-06, QA-13; DESIGN.md › Card
 * tags): the signed-in viewer's own role in it, who may see it, and a paid topping. A waiting
 * request for a group stays the „Čeká na schválení“ `StatusBadge` of Moje (Figma C-04).
 */
export type CardTagKind =
  // the viewer and an event
  | "organizer"
  | "approved"
  | "awaiting"
  // the viewer and a group
  | "admin"
  | "member"
  // visibility
  | "members-only"
  // a topped event (#69, #354): paid placement is never hidden (team 17. 11.)
  | "promoted"
  // promoted to the viewer (#104): their interest, near their home; paid, so it says so too
  | "recommended"
  // Správa HobbyHubu (#353): open reports on it, „3 nahlášení“ (the caller's `label`)
  | "reported"

const TAGS: Record<CardTagKind, { label: string; icon: LucideIcon }> = {
  organizer: { label: "Pořádám", icon: Flag },
  approved: { label: "Jdu", icon: Check },
  awaiting: { label: "Čekám na schválení", icon: Clock },
  admin: { label: "Spravuješ", icon: Settings2 },
  member: { label: "Jsi členem", icon: Check },
  "members-only": { label: "Jen pro členy", icon: Lock },
  promoted: { label: "Topováno", icon: TrendingUp },
  recommended: { label: "Propagováno", icon: Sparkles },
  reported: { label: "Nahlášeno", icon: Flag },
}

/**
 * An outline pill with an icon: never filled, so it never reads as the occupancy's
 * `StatusBadge` beside it.
 */
export function CardTag({
  kind,
  label: ownLabel,
  className,
}: {
  kind: CardTagKind
  /** Words of its own, with a count: „3 nahlášení“. */
  label?: string
  className?: string
}) {
  const { label, icon: Icon } = TAGS[kind]
  return (
    <span
      data-slot="card-tag"
      className={cn(
        "inline-flex min-h-6 max-w-full items-center gap-1 rounded-full border border-control-border px-2 py-0.5 text-xs leading-tight font-semibold text-foreground",
        className,
      )}
    >
      <Icon
        aria-hidden
        className="size-3.5 shrink-0"
      />
      {ownLabel ?? label}
    </span>
  )
}
