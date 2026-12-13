import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { TrendingUp } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { PlusOffer } from "@/components/PlusOffer/PlusOffer"
import { Button } from "@/components/ui/button"
import { isPremiumEnabled } from "@/config/env"
import { occupancyInBand } from "@/lib/occupancy"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import { ShareEventButton } from "@/features/events/components/detail/ShareEventButton"
import { startsIn } from "@/features/events/lib/homeCopy"
import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import { promotionWhoSentence } from "@/features/premium/lib/premiumCopy"

/**
 * An event of mine short of its minimum within 48 h, which its requests can't fill (N26, Figma
 * Moje › Pořádám › Vyžaduje pozornost): „Volejbal na Letné: do minima chybí 2, za 2 dny“, why
 * sharing helps and what promoting adds — „Sdílet odkaz“ the primary, „Promovat akci“ opens the
 * detail's dialog on promoting (?propagovat=1): an event short of people needs people who'd come,
 * not the top of the list (#104, review #579, #599). As `EventTopping` allows it: the paid plan
 * on, the event's own organizer (not a group's other admin), public (not members-only, not only
 * through its link); else only sharing.
 */
export function ShareOffer({
  event,
  viewerId,
  now = new Date(),
  isEnabled = isPremiumEnabled,
}: {
  event: MyEvent
  viewerId: string
  now?: Date
  isEnabled?: boolean
}) {
  const canPromote =
    isEnabled && event.organizer.id === viewerId && !event.membersOnly && !event.isPrivate
  const plans = useQuery({ ...plansQueryOptions(), enabled: canPromote })
  const promotion =
    canPromote && plans.data ? ` ${promotionWhoSentence(plans.data.promotionRadiusKm)}.` : ""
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
          {canPromote ? (
            <Button
              asChild
              variant="ghost"
              size="lg"
              className="h-11"
            >
              <Link
                to={ROUTES.eventDetail}
                params={{ eventId: event.id }}
                search={{ propagovat: 1 }}
              >
                Promovat akci
              </Link>
            </Button>
          ) : null}
        </>
      }
    >
      {`Pošli odkaz kamarádům.${promotion}`}
    </PlusOffer>
  )
}
