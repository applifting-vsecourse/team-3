import { describe, expect, it } from "vitest"

import { eventStructuredData, structuredDataJson } from "@/features/events/lib/eventStructuredData"
import { anEventDetail } from "@/features/events/test/anEvent"

const origin = "https://hobbyhub.example"

describe("eventStructuredData (QA-A019)", () => {
  it("a public event as schema.org/Event: name, dates, place, organizer and its page", () => {
    const event = anEventDetail({ priceCzk: 150, isFull: false })
    const data = eventStructuredData(event, origin)

    expect(data).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Event",
      name: event.title,
      startDate: event.startsAt.toISOString(),
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: { "@type": "Place", address: event.address },
      url: `${origin}/akce/${event.id}`,
      offers: { price: 150, priceCurrency: "CZK", availability: "https://schema.org/InStock" },
    })
  })

  it("the organizer by the nickname the visitor sees, never the full name", () => {
    const event = anEventDetail({ group: null })
    const data = eventStructuredData(
      {
        ...event,
        organizer: { ...event.organizer, nickname: "Petra K.", fullName: "Petra Kovářová" },
      },
      origin,
    )
    expect(data?.organizer).toEqual({ "@type": "Person", name: "Petra K." })
  })

  it("cancelled says so; a full one is sold out; no price, no offer", () => {
    expect(eventStructuredData(anEventDetail({ status: "cancelled" }), origin)).toMatchObject({
      eventStatus: "https://schema.org/EventCancelled",
    })
    expect(
      eventStructuredData(anEventDetail({ priceCzk: 0, isFull: true }), origin)?.offers,
    ).toMatchObject({ price: 0, availability: "https://schema.org/SoldOut" })
    expect(eventStructuredData(anEventDetail({ priceCzk: null }), origin)).not.toHaveProperty(
      "offers",
    )
  })

  it("a link-only, members-only or deactivated event has none", () => {
    expect(eventStructuredData(anEventDetail({ visibility: "private" }), origin)).toBeNull()
    expect(eventStructuredData(anEventDetail({ visibility: "members" }), origin)).toBeNull()
    expect(eventStructuredData(anEventDetail({ status: "hidden" }), origin)).toBeNull()
  })

  it("a title can't close the script it is written into", () => {
    expect(structuredDataJson({ name: "</script><b>" })).toBe('{"name":"\\u003c/script>\\u003cb>"}')
  })
})
