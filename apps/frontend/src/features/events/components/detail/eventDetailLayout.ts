import type { ReactNode } from "react"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import type { SaveEventToggleProps } from "@/features/events/components/card/SaveEventToggle"

/** What the detail is made of; the desktop and the phone each lay it out in their own order. */
export type EventDetailParts = Record<
  | "band"
  | "photo"
  | "hiddenNotice"
  | "capacity"
  | "facts"
  | "map"
  | "calendar"
  | "about"
  | "messages"
  | "participants"
  | "organizer"
  | "cancelSection"
  | "similar"
  | "report"
  | "participation"
  | "organizerActions"
  | "promotionOffer",
  ReactNode
>

export type EventDetailLayoutProps = {
  event: EventDetail
  parts: EventDetailParts
  save?: SaveEventToggleProps
  isShareInAction: boolean
  isShareNudged: boolean
  /** On a phone the organizer's part right under the capacity: requests wait. */
  isManagementFirst: boolean
}
