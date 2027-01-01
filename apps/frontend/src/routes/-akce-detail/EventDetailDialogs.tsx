import { useNavigate } from "@tanstack/react-router"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { ShareEventButton } from "@/features/events/components/detail/ShareEventButton"
import { PublishedDialog } from "@/features/premium/components/topping/PublishedDialog"
import type { EventDetailSearch } from "@/features/premium/lib/premiumSearch"
import { canMakeVisible } from "@/features/premium/lib/promotionOffer"

type EventDetailDialogsProps = {
  event: EventDetail
  viewerId: string | null | undefined
  search: EventDetailSearch
}

/**
 * „Akce je venku“ right after publishing (?zverejneno=1). Its state lives in the URL, so closing
 * it rewrites it; „Topovat“ goes on to the dialog of `EventVisibility`.
 */
export function EventDetailDialogs({ event, viewerId, search }: EventDetailDialogsProps) {
  const navigate = useNavigate()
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
    <PublishedDialog
      viewerId={event.organizer.id}
      isOpen={search.zverejneno === 1 && viewerId === event.organizer.id}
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
        canMakeVisible(event, event.organizer.id)
          ? () => replaceSearch((prev) => ({ ...prev, zverejneno: undefined, topovat: 1 }))
          : undefined
      }
    />
  )
}
