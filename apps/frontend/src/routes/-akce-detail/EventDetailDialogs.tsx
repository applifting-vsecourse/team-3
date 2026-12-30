import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import { isPremiumEnabled } from "@/config/env"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { eventKeys } from "@/features/events/api/eventsQueryOptions"
import { homeKeys } from "@/features/events/api/homeQueryOptions"
import { ShareEventButton } from "@/features/events/components/detail/ShareEventButton"
import { EventTopping } from "@/features/premium/components/topping/EventTopping"
import { PublishedDialog } from "@/features/premium/components/topping/PublishedDialog"
import {
  dialogSearchOnOpen,
  dialogTabOf,
  type EventDetailSearch,
} from "@/features/premium/lib/premiumSearch"

type EventDetailDialogsProps = {
  event: EventDetail
  viewerId: string | null | undefined
  search: EventDetailSearch
}

/**
 * The organizer's dialogs that the address opens: „Akce je venku“ right after publishing
 * (?zverejneno=1), and topping or promotion (?topovat=1, ?propagovat=1) from the e-mail, the
 * payment or the button. Their state lives in the URL, so closing one rewrites it.
 */
export function EventDetailDialogs({ event, viewerId, search }: EventDetailDialogsProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { topovat, propagovat, zverejneno } = search
  const replaceSearch = (next: (prev: EventDetailSearch) => EventDetailSearch) =>
    // the page under the dialog stays where it was: the router would scroll it to the top
    // And the anchor stays (it picks the management's tab on a phone), without jumping to it.
    void navigate({
      to: ".",
      search: next,
      hash: true,
      replace: true,
      resetScroll: false,
      hashScrollIntoView: false,
    })

  return (
    <>
      <PublishedDialog
        viewerId={event.organizer.id}
        isOpen={zverejneno === 1 && viewerId === event.organizer.id}
        onClose={() => replaceSearch((prev) => ({ ...prev, zverejneno: undefined }))}
        share={
          <ShareEventButton
            event={event}
            label="Sdílet odkaz"
            variant="default"
            className="h-11"
          />
        }
        onTop={
          // the rules of EventTopping: the paid plan on, the organizer, a public
          // published event still ahead
          isPremiumEnabled &&
          event.status === "published" &&
          event.visibility === "public" &&
          event.startsAt > new Date()
            ? () => replaceSearch((prev) => ({ ...prev, zverejneno: undefined, topovat: 1 }))
            : undefined
        }
      />
      <EventTopping
        event={event}
        viewerId={viewerId}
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
          replaceSearch(() =>
            isOpen
              ? dialogSearchOnOpen(event.missingToMin ?? 0)
              : { topovat: undefined, propagovat: undefined },
          )
        }
      />
    </>
  )
}
