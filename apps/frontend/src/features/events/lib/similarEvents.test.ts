import { describe, expect, it } from "vitest"

import { similarEventsSearch } from "@/features/events/lib/similarEvents"
import { anEventDetail } from "@/features/events/test/anEvent"

describe("similarEventsSearch", () => {
  it("is /akce's search for the event's activity in its locality", () => {
    expect(similarEventsSearch(anEventDetail())).toEqual({
      lokalita: "praha-8",
      aktivita: "jazykovy-tandem",
    })
  })
})
