import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { eventKeys } from "@/features/events/api/eventsQueryOptions"
import { homeKeys } from "@/features/events/api/homeQueryOptions"
import { EventTopping } from "@/features/premium/components/topping/EventTopping"
import {
  dialogSearchOnOpen,
  dialogTabOf,
  type EventDetailSearch,
} from "@/features/premium/lib/premiumSearch"

type EventVisibilityProps = {
  event: EventDetail
  viewerId: string | null | undefined
  search: EventDetailSearch
  hasPromotionOffer?: boolean
}

/**
 * Topping and promoting the event, with the dialog the address opens (?topovat=1, ?propagovat=1)
 * from the e-mail, the payment or the button. Its state lives in the URL, so closing it rewrites
 * it.
 */
export function EventVisibility({
  event,
  viewerId,
  search,
  hasPromotionOffer,
}: EventVisibilityProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { topovat, propagovat } = search
  return (
    <EventTopping
      event={event}
      viewerId={viewerId}
      hasPromotionOffer={hasPromotionOffer}
      isOpen={topovat === 1 || propagovat === 1}
      initialTab={dialogTabOf({ topovat, propagovat })}
      // on top of the lists and the landing page now, and the detail's own flag
      onTopped={() => {
        void queryClient.invalidateQueries({ queryKey: [...eventKeys.details(), event.id] })
        void queryClient.invalidateQueries({ queryKey: eventKeys.lists() })
        // named on its own, so the landing page stays fresh even if its key moves
        void queryClient.invalidateQueries({ queryKey: homeKeys.all() })
      }}
      onOpenChange={(isOpen) =>
        void navigate({
          to: ".",
          search: (): EventDetailSearch =>
            isOpen
              ? // promoted already: what is left to turn on is the topping
                dialogSearchOnOpen(event.recommendedUntil ? 0 : event.missingToMin)
              : { topovat: undefined, propagovat: undefined },
          replace: true,
          hash: true,
          resetScroll: false,
          hashScrollIntoView: false,
        })
      }
    />
  )
}
