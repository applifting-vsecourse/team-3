import { describe, expect, it } from "vitest"

import { eventPageCrumbs } from "@/features/events/lib/eventDetailNav"

const event = { id: "e1", title: "Ranní běh", group: null }

describe("eventPageCrumbs", () => {
  it("leads to the event, a group's event through its group", () => {
    expect(eventPageCrumbs(event)).toEqual([
      { label: "Akce", to: "/akce" },
      { label: "Ranní běh", to: "/akce/$eventId", params: { eventId: "e1" } },
    ])
    const inGroup = { ...event, group: { id: "g1", name: "Běžci" } }
    expect(eventPageCrumbs(inGroup).map((crumb) => crumb.label)).toEqual([
      "Skupiny",
      "Běžci",
      "Ranní běh",
    ])
  })

  it("only the list until the event loads", () => {
    expect(eventPageCrumbs(undefined)).toEqual([{ label: "Akce", to: "/akce" }])
  })
})
