import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { TrendingUp } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { PlusOffer } from "@/components/PlusOffer/PlusOffer"
import { Button } from "@/components/ui/button"
import { occupancyInBand } from "@/lib/occupancy"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import { ShareEventButton } from "@/features/events/components/ShareEventButton"
import { startsIn } from "@/features/events/lib/homeCopy"
import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import { TOPPING_WHERE, toppingDaysLabel } from "@/features/premium/lib/premiumCopy"

/**
 * An event of mine short of its minimum within 48 h, which its requests can't fill (N26, Figma
 * Moje › Pořádám › Vyžaduje pozornost): „Volejbal na Letné: do minima chybí 2, za 2 dny“, why
 * sharing helps and what topping adds — „Sdílet odkaz“ the primary, „Topovat akci“ opens the
 * detail's topping dialog (?topovat=1).
 */
export function ShareOffer({ event, now = new Date() }: { event: MyEvent; now?: Date }) {
  const plans = useQuery(plansQueryOptions())
  const topping = plans.data
    ? ` Topování ji navíc na ${toppingDaysLabel(plans.data.toppingDays)} dá první ${TOPPING_WHERE}.`
    : ""
  return (
    <PlusOffer
      icon={TrendingUp}
      title={`${event.title}: ${occupancyInBand(event)}, ${startsIn(event.startsAt, now)}`}
      actions={
        <>
          <ShareEventButton
            event={event}
            label="Sdílet odkaz"
            variant="default"
            className="h-11"
          />
          <Button
            asChild
            variant="ghost"
            size="lg"
            className="h-11"
          >
            <Link
              to={ROUTES.eventDetail}
              params={{ eventId: event.id }}
              search={{ topovat: 1 }}
            >
              Topovat akci
            </Link>
          </Button>
        </>
      }
    >
      {`Pošli odkaz kamarádům.${topping}`}
    </PlusOffer>
  )
}
