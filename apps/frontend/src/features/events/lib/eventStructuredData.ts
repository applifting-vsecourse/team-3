import { photoOf } from "@/lib/image"
import { personLabel } from "@/lib/person"

import type { EventDetail } from "@/features/events/api/eventSchemas"

/**
 * schema.org/Event for a public event's detail (QA-A019): Google shows events with it in its
 * „Events“ results, as it does Eventbrite's, Meetup's and Luma's (Google Search Central › Event
 * structured data). Only what the public detail shows anyway, and only for a public event — a
 * link-only, members-only or deactivated one gets none. The organizer by the name the visitor
 * sees (the nickname), a group's event by the group's name. `origin` makes the URLs absolute.
 */
export function eventStructuredData(
  event: EventDetail,
  origin: string,
): Record<string, unknown> | null {
  if (event.visibility !== "public" || event.status === "hidden") return null
  const url = new URL(`/akce/${event.id}`, origin).toString()
  const image = photoOf(event)?.src
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    startDate: event.startsAt.toISOString(),
    ...(event.endsAt ? { endDate: event.endsAt.toISOString() } : {}),
    eventStatus:
      event.status === "cancelled"
        ? "https://schema.org/EventCancelled"
        : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: event.address,
      address: event.address,
      geo: { "@type": "GeoCoordinates", latitude: event.lat, longitude: event.lng },
    },
    organizer: event.group
      ? { "@type": "Organization", name: event.group.name }
      : { "@type": "Person", name: personLabel({ ...event.organizer, fullName: null }) },
    url,
    ...(image ? { image: [new URL(image, origin).toString()] } : {}),
    ...(event.description ? { description: event.description } : {}),
  }
  // the price only when the organizer gave one: „neuvedeno“ isn't free
  if (event.priceCzk !== null && event.priceCzk !== undefined) {
    data.offers = {
      "@type": "Offer",
      price: event.priceCzk,
      priceCurrency: "CZK",
      availability: event.isFull ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      url,
    }
  }
  return data
}

/** The JSON for a `<script type="application/ld+json">`: `<` escaped, so a title can't end it. */
export const structuredDataJson = (data: Record<string, unknown>): string =>
  JSON.stringify(data).replace(/</g, "\\u003c")
