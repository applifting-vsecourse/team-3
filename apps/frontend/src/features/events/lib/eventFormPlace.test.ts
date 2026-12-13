import { describe, expect, it } from "vitest"

import { mapCenterOf, suggestedCenterOf } from "@/features/events/lib/eventFormPlace"

const praha = {
  id: "l-praha",
  slug: "praha",
  name: "Praha",
  parentId: null,
  lat: 50.08,
  lng: 14.44,
}
const louny = { id: "l-louny", slug: "louny", name: "Louny", parentId: null, lat: 50.36, lng: 13.8 }

describe("mapCenterOf", () => {
  it("the picked locality, then the page's guess, then Prague, then the first", () => {
    const guess = { lat: 49.2, lng: 16.6 }
    expect(mapCenterOf([louny, praha], louny, guess)).toBe(louny)
    expect(mapCenterOf([louny, praha], undefined, guess)).toBe(guess)
    expect(mapCenterOf([louny, praha], undefined, undefined)).toBe(praha)
    expect(mapCenterOf([louny], undefined, undefined)).toBe(louny)
    expect(mapCenterOf([], undefined, undefined)).toEqual({ lat: 50.0755, lng: 14.4378 })
  })
})

describe("suggestedCenterOf", () => {
  const farFromLouny = { lat: 50.08, lng: 14.44 }
  const nearLouny = { lat: 50.361, lng: 13.801 }

  it("offers the locality only after it was picked by hand and the pin is far", () => {
    expect(suggestedCenterOf(true, farFromLouny, louny)).toBe(louny)
    expect(suggestedCenterOf(false, farFromLouny, louny)).toBeNull()
    expect(suggestedCenterOf(true, nearLouny, louny)).toBeNull()
    expect(suggestedCenterOf(true, null, louny)).toBeNull()
    expect(suggestedCenterOf(true, farFromLouny, undefined)).toBeNull()
  })
})
