import { Link } from "@tanstack/react-router"
import { ChevronRight, Sparkles, TrendingUp } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { placementEndDay, placementRange } from "@/lib/placementDates"
import { cn } from "@/lib/utils"

import type { Placement } from "@/features/premium/api/premiumSchemas"

// the icons and the words of the event cards' tags
const KINDS = {
  topping: { label: "Topováno", icon: TrendingUp },
  promotion: { label: "Promováno", icon: Sparkles },
} as const

/** „Večerní běh / Topováno do 25. 10.“, once over „Topováno 9. – 12. 10.“; opens the event. */
export function PlacementRow({ placement, now }: { placement: Placement; now: Date }) {
  const { event, startsAt, endsAt, isRunning } = placement
  const { label, icon: Icon } = KINDS[placement.kind]
  return (
    <li>
      <Link
        to={ROUTES.eventDetail}
        params={{ eventId: event.id }}
        className="flex items-center gap-3 rounded-lg py-2"
      >
        <Icon
          aria-hidden
          className={cn("size-5 shrink-0", !isRunning && "text-muted-foreground")}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold wrap-anywhere">{event.title}</span>
          <span className="text-sm text-muted-foreground">
            {isRunning
              ? `${label} do ${placementEndDay(endsAt)}`
              : `${label} ${placementRange(startsAt, endsAt, now)}`}
          </span>
        </span>
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground"
        />
      </Link>
    </li>
  )
}
