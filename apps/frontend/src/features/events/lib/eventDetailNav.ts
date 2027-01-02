import { ROUTES } from "@/app/routes"
import type { BackLinkProps } from "@/components/BackLink/BackLink"
import type { Crumb } from "@/components/Breadcrumbs/Breadcrumbs"

import type { EventDetail } from "@/features/events/api/eventSchemas"

export type EventBack = Omit<BackLinkProps, "isIconOnlyOnMobile">

/** Back to the list of events — the detail and its loading or error states (the page too). */
export const EVENTS_BACK: EventBack = {
  to: ROUTES.events,
  fallbackLabel: "Všechny akce",
  label: "Akce",
}

/**
 * Where the event sits (N27): a group's event under its group, any other under Akce — the
 * event itself is the title right under them.
 */
export function eventCrumbs(event: Pick<EventDetail, "group">): Crumb[] {
  return event.group
    ? [
        { label: "Skupiny", to: ROUTES.groups },
        { label: event.group.name, to: ROUTES.groupDetail, params: { groupId: event.group.id } },
      ]
    : [{ label: "Akce", to: ROUTES.events }]
}

/** Above a page of the event itself (its edit form): where it sits and the event; until it loads, the list. */
export function eventPageCrumbs(
  event: Pick<EventDetail, "id" | "title" | "group"> | undefined,
): Crumb[] {
  return event
    ? [
        ...eventCrumbs(event),
        { label: event.title, to: ROUTES.eventDetail, params: { eventId: event.id } },
      ]
    : [{ label: "Akce", to: ROUTES.events }]
}
