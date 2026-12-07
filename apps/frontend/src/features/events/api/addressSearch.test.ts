import { afterEach, describe, expect, it, vi } from "vitest"

import type { Locality } from "@/lib/catalog/catalogSchemas"

import {
  addressSearchUrl,
  localityOfAddress,
  nearestTown,
  reverseAddress,
  toAddressSuggestions,
} from "@/features/events/api/addressSearch"

afterEach(() => vi.unstubAllGlobals())

const feature = (properties: Record<string, string>, [lng, lat] = [14.4, 50.1]) => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [lng, lat] },
  properties: { country: "Česko", countrycode: "CZ", ...properties },
})

// shapes as Photon returns them (25. 10. 2026)
const letenska = feature(
  {
    osm_key: "place",
    osm_value: "house",
    type: "house",
    housenumber: "525/15",
    street: "Letenská",
    district: "Malá Strana",
    city: "Praha",
    postcode: "118 00",
  },
  [14.4072071, 50.0891477],
)
const podvinnyMlyn = (locality?: string) =>
  feature({
    osm_key: "highway",
    osm_value: "residential",
    type: "street",
    name: "Podvinný mlýn",
    ...(locality ? { locality } : {}),
    district: "Praha 9",
    city: "Praha",
  })

describe("toAddressSuggestions", () => {
  it("writes an address as people do: no cadastral number, owner prefix or small first letter (#167)", () => {
    const at = (properties: Record<string, string>) => ({
      geometry: { coordinates: [14.0, 49.0] },
      properties: { countrycode: "CZ", ...properties },
    })

    const suggestions = toAddressSuggestions({
      features: [
        at({
          name: "Město Prachatice - Velké náměstí",
          street: "Velké náměstí",
          city: "Prachatice",
          district: "Prachatice I",
        }),
        // the same square once more, only in another case
        at({ name: "velké náměstí", type: "street", city: "Prachatice", locality: "Prachatice Ⅰ" }),
        at({ name: "náměstí Míru", type: "street", city: "Kolín", district: "Kolín II" }),
        // a hyphen in the town's name doesn't end the owner in front (review #615)
        at({ name: "Statutární město Frýdek-Místek - Magistrát", city: "Frýdek-Místek" }),
      ],
    })

    expect(suggestions.map(({ address }) => address)).toEqual([
      "Velké náměstí, Prachatice",
      "Náměstí Míru, Kolín",
      "Magistrát, Frýdek-Místek",
    ])
  })

  it("writes a house as street and number, then the town and its part", () => {
    expect(toAddressSuggestions({ features: [letenska] })).toEqual([
      {
        address: "Letenská 525/15, Praha – Malá Strana",
        title: "Letenská 525/15",
        area: "Praha – Malá Strana",
        district: "Malá Strana",
        city: "Praha",
        lat: 50.0891477,
        lng: 14.4072071,
      },
    ])
  })

  it("names a numbered Prague district with its quarter", () => {
    const [suggestion] = toAddressSuggestions({
      features: [
        feature({
          type: "house",
          osm_key: "place",
          housenumber: "53/52",
          street: "Křižíkova",
          locality: "Karlín",
          district: "Praha 8",
          city: "Praha",
        }),
      ],
    })

    expect(suggestion?.address).toBe("Křižíkova 53/52, Praha 8 – Karlín")
  })

  it("puts a place's name before its street", () => {
    const [hall, school] = toAddressSuggestions({
      features: [
        feature({
          type: "house",
          osm_key: "leisure",
          name: "Sportovní hala Fortuna",
          street: "Za Elektrárnou",
          locality: "Holešovice",
          district: "Praha 7",
          city: "Praha",
        }),
        feature({
          type: "house",
          osm_key: "amenity",
          name: "Sportovní hala VŠE",
          street: "Na Třebešíně",
          housenumber: "3215/1",
          district: "obvod Praha 10",
          city: "Praha",
        }),
      ],
    })

    expect(hall?.address).toBe("Sportovní hala Fortuna, Za Elektrárnou, Praha 7 – Holešovice")
    expect(school?.address).toBe("Sportovní hala VŠE, Na Třebešíně 3215/1, Praha 10")
  })

  it("outside Prague: the town and its part", () => {
    const [suggestion] = toAddressSuggestions({
      features: [
        feature({
          type: "house",
          osm_key: "place",
          housenumber: "366/1",
          street: "Sokolská",
          district: "Veveří",
          city: "Brno",
          county: "okres Brno-město",
        }),
      ],
    })

    expect(suggestion?.address).toBe("Sokolská 366/1, Brno – Veveří")
  })

  it("a street comes once per part of town, and five suggestions at most", () => {
    const suggestions = toAddressSuggestions({
      features: [
        podvinnyMlyn("Balabenka"),
        podvinnyMlyn("Prosek"),
        podvinnyMlyn(),
        podvinnyMlyn("Prosek"),
        ...["A", "B", "C", "D"].map((name) => feature({ type: "street", name, city: "Praha" })),
      ],
    })

    expect(suggestions.map((s) => s.address)).toEqual([
      "Podvinný mlýn, Praha 9 – Balabenka",
      "Podvinný mlýn, Praha 9 – Prosek",
      "Podvinný mlýn, Praha 9",
      "A, Praha",
      "B, Praha",
    ])
  })

  it("leaves out addresses over the border", () => {
    const cieszyn = {
      ...feature({ type: "street", name: "Głęboka", city: "Cieszyn" }, [18.63, 49.75]),
    }
    cieszyn.properties = { ...cieszyn.properties, country: "Polska", countrycode: "PL" }

    const suggestions = toAddressSuggestions({
      features: [cieszyn, feature({ type: "street", name: "Hlavní třída", city: "Český Těšín" })],
    })

    expect(suggestions.map((s) => s.address)).toEqual(["Hlavní třída, Český Těšín"])
  })

  it("refuses an answer that isn't Photon's", () => {
    expect(() => toAddressSuggestions({ error: "Bad request" })).toThrow()
  })
})

describe("localityOfAddress – a village the catalog doesn't have", () => {
  const town = (id: string, name: string, lat: number, lng: number): Locality => ({
    id,
    slug: id,
    name,
    parentId: null,
    lat,
    lng,
  })
  const ustiNadOrlici = town("usti-nad-orlici", "Ústí nad Orlicí", 49.9738, 16.3942)
  const letohrad = town("letohrad", "Letohrad", 50.0357, 16.4988)
  const pardubice = town("pardubice", "Pardubice", 50.0343, 15.7812)
  const localities = [pardubice, ustiNadOrlici, letohrad]

  it("gets the nearest town: Dolní Dobrouč → Letohrad", () => {
    expect(
      localityOfAddress(
        { city: "Dolní Dobrouč", lat: 49.993, lng: 16.497 },
        localities,
        "pardubice",
      ),
    ).toBe(letohrad)
  })

  it("can require the actual municipality instead of silently choosing a nearby town", () => {
    expect(
      localityOfAddress({ city: "Dolní Dobrouč", lat: 49.993, lng: 16.497 }, localities, "", {
        allowNearest: false,
      }),
    ).toBeUndefined()
  })

  it("a town of the catalog wins over a nearer one by name", () => {
    expect(
      localityOfAddress(
        { city: "Ústí nad Orlicí", lat: 50.03, lng: 16.49 },
        localities,
        "pardubice",
      ),
    ).toBe(ustiNadOrlici)
  })

  it("a town of the same name far away is another place: Planá u Českých Budějovic isn't Planá u Tachova", () => {
    const planaTachov = town("plana", "Planá", 49.8682, 12.7438)
    const ceskeBudejovice = town("ceske-budejovice", "České Budějovice", 48.9745, 14.4743)
    expect(
      localityOfAddress(
        { city: "Planá", lat: 48.948, lng: 14.433 },
        [planaTachov, ceskeBudejovice],
        "",
      ),
    ).toBe(ceskeBudejovice)
  })

  it("nothing within 20 km leaves the choice alone", () => {
    expect(
      localityOfAddress({ city: "Horní Lomná", lat: 49.52, lng: 18.64 }, localities, "pardubice"),
    ).toBeUndefined()
  })
})

describe("nearestTown", () => {
  const louny: Locality = {
    id: "louny",
    slug: "louny",
    name: "Louny",
    parentId: null,
    lat: 50.3573,
    lng: 13.7969,
  }
  it("suggests the nearest town for a field outside Louny", () => {
    expect(nearestTown({ lat: 50.394403, lng: 13.883629 }, [louny])).toEqual(louny)
  })
  it("does not suggest a town more than 20 km away", () => {
    expect(nearestTown({ lat: 50.0755, lng: 14.4378 }, [louny])).toBeUndefined()
  })
})

describe("addressSearchUrl", () => {
  it("asks for addresses in Czechia, near the given point", () => {
    const url = new URL(addressSearchUrl("Letenská 15", { lat: 50.11, lng: 14.47 }))

    expect(url.origin + url.pathname).toBe("https://photon.komoot.io/api/")
    expect(url.searchParams.get("q")).toBe("Letenská 15")
    expect(url.searchParams.get("lang")).toBe("default")
    expect(url.searchParams.get("lat")).toBe("50.1100")
    expect(url.searchParams.get("lon")).toBe("14.4700")
    expect(url.searchParams.get("bbox")).toBe("12.09,48.55,18.86,51.06")
    expect(url.searchParams.get("countrycode")).toBe("CZ")
  })
})

describe("reverseAddress", () => {
  it("looks up the selected point and accepts a nearby Czech address", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ features: [letenska] }))
    vi.stubGlobal("fetch", fetchMock)
    const signal = new AbortController().signal
    const result = await reverseAddress({ lat: 50.0891477, lng: 14.4072071 }, signal)
    expect(result?.address).toBe("Letenská 525/15, Praha – Malá Strana")
    const url = new URL(fetchMock.mock.calls[0]![0] as string)
    expect(url.pathname).toBe("/reverse")
    expect(url.searchParams.get("lat")).toBe("50.0891477")
    expect(url.searchParams.get("lon")).toBe("14.4072071")
    expect(url.searchParams.get("lang")).toBe("default")
    expect(fetchMock.mock.calls[0]![1]).toEqual({ signal })
  })

  it("does not fill a distant address", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ features: [letenska] })))
    await expect(
      reverseAddress({ lat: 50.11, lng: 14.47 }, new AbortController().signal),
    ).resolves.toBeUndefined()
  })
})

describe("localityOfAddress", () => {
  const locality = (id: string, name: string, parentId: string | null = null): Locality => ({
    id,
    slug: id,
    name,
    parentId,
    lat: 50,
    lng: 14,
  })
  const praha = locality("praha", "Praha")
  const praha8 = locality("praha-8", "Praha 8", "praha")
  const brno = locality("brno", "Brno")
  const ostrava = locality("ostrava", "Ostrava")
  const zabreh = locality("zabreh", "Zábřeh")
  const ustiNadOrlici = locality("usti-nad-orlici", "Ústí nad Orlicí")
  const localities = [praha, praha8, brno, ostrava, zabreh, ustiNadOrlici]

  it("a Prague district in the address is more precise than „Praha“", () => {
    expect(localityOfAddress({ district: "Praha 8", city: "Praha" }, localities, "praha")).toBe(
      praha8,
    )
  })

  it("another town of the catalog replaces the chosen one", () => {
    expect(localityOfAddress({ district: "Veveří", city: "Brno" }, localities, "praha-8")).toBe(
      brno,
    )
  })

  it("an address that only says „Praha“ leaves a chosen district alone", () => {
    expect(
      localityOfAddress({ district: "Malá Strana", city: "Praha" }, localities, "praha-8"),
    ).toBeUndefined()
  })

  it("a town the catalog doesn't have leaves the choice alone", () => {
    expect(
      localityOfAddress({ district: "Kolín I", city: "Kolín" }, localities, "praha"),
    ).toBeUndefined()
  })

  it("any Czech town of the catalog counts, e.g. Ústí nad Orlicí (PO 26. 10.)", () => {
    expect(
      localityOfAddress({ district: "Hylváty", city: "Ústí nad Orlicí" }, localities, "praha"),
    ).toBe(ustiNadOrlici)
  })

  it("a part of a town named like another town is still that town (Zábřeh in Ostrava)", () => {
    expect(localityOfAddress({ district: "Zábřeh", city: "Ostrava" }, localities, "praha")).toBe(
      ostrava,
    )
  })

  it("without a city, the district is the town", () => {
    expect(localityOfAddress({ district: "Zábřeh" }, localities, "praha")).toBe(zabreh)
  })

  it("the locality already chosen needs no change", () => {
    expect(
      localityOfAddress({ district: "Praha 8", city: "Praha" }, localities, "praha-8"),
    ).toBeUndefined()
  })
})
