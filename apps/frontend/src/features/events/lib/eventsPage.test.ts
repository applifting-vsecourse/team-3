import { describe, expect, it } from "vitest"

import {
  eventsPageLine,
  eventsPageTitle,
  listExtent,
  mapFitKey,
  offeredPickTabs,
} from "@/features/events/lib/eventsPage"
import { PICK_DESCRIPTIONS, WHOLE_COUNTRY } from "@/features/events/lib/eventsSearch"

describe("offeredPickTabs", () => {
  it("„Podle tvých zájmů“ only signed in, „Kousek od tebe“ only with a centre", () => {
    const picks = (isSignedIn: boolean, hasCenter: boolean) =>
      offeredPickTabs(isSignedIn, hasCenter).map(({ pick }) => pick)
    expect(picks(false, false)).not.toContain("podle-zajmu")
    expect(picks(false, false)).not.toContain("kousek-od-tebe")
    expect(picks(true, true)).toContain("podle-zajmu")
    expect(picks(true, true)).toContain("kousek-od-tebe")
    expect(picks(false, false)[0]).toBeUndefined()
  })
})

describe("eventsPageTitle", () => {
  it("the pick's name, „Akce“ without filters, otherwise filtered", () => {
    expect(eventsPageTitle({})).toBe("Akce")
    expect(eventsPageTitle({ q: "šachy" })).toBe("Akce podle tvých filtrů")
    expect(eventsPageTitle({ vyber: "tento-vikend" })).not.toBe("Akce")
  })
})

describe("listExtent", () => {
  const loaded = { isPending: false, error: null, hasMore: false, termin: undefined }

  it("empty only once loaded without an error", () => {
    expect(listExtent({ ...loaded, events: [] }).isListEmpty).toBe(true)
    expect(listExtent({ ...loaded, isPending: true, events: undefined }).isListEmpty).toBe(false)
    expect(listExtent({ ...loaded, error: new Error("x"), events: [] }).isListEmpty).toBe(false)
  })

  it("short: some events, no more to load, not the past", () => {
    expect(listExtent({ ...loaded, events: [1] }).isListShort).toBe(true)
    expect(listExtent({ ...loaded, events: [1], hasMore: true }).isListShort).toBe(false)
    expect(listExtent({ ...loaded, events: [1], termin: "probehle" }).isListShort).toBe(false)
    expect(listExtent({ ...loaded, events: [] }).isListShort).toBe(false)
  })
})

describe("mapFitKey", () => {
  it("none without pins; a new key for another search or another kind of view", () => {
    expect(mapFitKey({}, 0, false, false)).toBeUndefined()
    const list = mapFitKey({ q: "a" }, 3, false, false)
    expect(mapFitKey({ q: "a" }, 5, false, false)).toBe(list)
    expect(mapFitKey({ q: "b" }, 3, false, false)).not.toBe(list)
    expect(mapFitKey({ q: "a" }, 3, true, false)).not.toBe(list)
    expect(mapFitKey({ q: "a" }, 3, false, true)).not.toBe(list)
  })
})

describe("eventsPageLine", () => {
  const base = {
    search: {},
    localityName: "Praha 3",
    hasMapArea: false,
    sort: "termin" as const,
    isLocalityGuessed: false,
    offeredPick: undefined,
    isSignedIn: false,
  }

  it("which events where, with the okolí and a guessed locality", () => {
    expect(eventsPageLine(base)).toBe("Nadcházející akce v lokalitě Praha 3.")
    expect(eventsPageLine({ ...base, search: { okoli: "10" } })).toBe(
      "Nadcházející akce v lokalitě Praha 3 a okolí do 10 km.",
    )
    expect(eventsPageLine({ ...base, isLocalityGuessed: true })).toBe(
      "Nadcházející akce v lokalitě Praha 3. Lokalitu odhadujeme podle připojení.",
    )
  })

  it("the map's area, and the order the past and all of Czechia need", () => {
    expect(eventsPageLine({ ...base, hasMapArea: true })).toBe("Nadcházející akce ve výřezu mapy.")
    expect(eventsPageLine({ ...base, search: { termin: "probehle" } })).toBe(
      "Proběhlé akce v lokalitě Praha 3, od nejnovější.",
    )
    expect(eventsPageLine({ ...base, search: { okoli: WHOLE_COUNTRY }, sort: "vzdalenost" })).toBe(
      "Nadcházející akce v celém Česku, nejbližší k lokalitě Praha 3 první.",
    )
  })

  it("keeps its place until the catalog names the locality, and adds what a pick shows", () => {
    expect(eventsPageLine({ ...base, localityName: undefined })).toBe("\u00a0")
    expect(eventsPageLine({ ...base, offeredPick: "tento-vikend" })).toBe(
      `Nadcházející akce v lokalitě Praha 3. ${PICK_DESCRIPTIONS["tento-vikend"]}`,
    )
  })
})
