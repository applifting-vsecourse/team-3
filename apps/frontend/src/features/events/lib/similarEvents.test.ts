import { describe, expect, it } from "vitest"

import { similarEventsSearch } from "@/features/events/lib/similarEvents"

describe("similarEventsSearch", () => {
  it("is /akce's search for the event's activity in its locality", () => {
    expect(
      similarEventsSearch({
        locality: { id: "l1", slug: "praha-7", name: "Praha 7" },
        activity: { id: "a1", slug: "volejbal", name: "Volejbal" },
      } as never),
    ).toEqual({ lokalita: "praha-7", aktivita: "volejbal" })
  })
})
