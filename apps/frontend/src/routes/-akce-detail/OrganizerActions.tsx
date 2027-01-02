import type { ReactNode } from "react"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import type { EventDetailSearch } from "@/features/premium/lib/premiumSearch"

import { EventDetailDialogs } from "./EventDetailDialogs"
import { EventModeration } from "./EventModeration"

type OrganizerActionsProps = {
  event: EventDetail
  viewerId: string | null | undefined
  search: EventDetailSearch
  /** The quiet „Zviditelnit akci“; the offer to promote has a place of its own. */
  visibility?: ReactNode
}

/** The superadmin's intervention, and the organizer's dialogs the address opens. */
export function OrganizerActions({ event, viewerId, search, visibility }: OrganizerActionsProps) {
  return (
    <>
      <EventModeration
        event={event}
        viewerId={viewerId ?? ""}
      />
      <EventDetailDialogs
        event={event}
        viewerId={viewerId}
        search={search}
      />
      {visibility}
    </>
  )
}
