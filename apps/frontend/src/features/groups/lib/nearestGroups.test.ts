import { describe, expect, it } from "vitest"

import type { Group } from "@/features/groups/api/groupSchemas"

import { nearestGroups } from "./nearestGroups"

const locality = (id: string, slug: string, lat: number, lng: number) => ({
  id,
  slug,
  name: slug,
  parentId: null,
  lat,
  lng,
})
const localities = [
  locality("l-brod", "cesky-brod", 50.07, 14.86),
  locality("l-kolin", "kolin", 50.03, 15.2),
  locality("l-praha", "praha", 50.08, 14.43),
  locality("l-brno", "brno", 49.2, 16.61),
]
const group = (id: string, localityId: string) =>
  ({ id, name: id, locality: { id: localityId, slug: localityId, name: localityId } }) as Group

// #469: an empty /skupiny shows the nearest groups, as /akce shows the nearest events
describe("nearestGroups", () => {
  it("orders the country's groups by how far their locality is, with the distance", () => {
    const near = nearestGroups(
      [group("brno", "l-brno"), group("praha", "l-praha"), group("kolin", "l-kolin")],
      localities,
      "cesky-brod",
    )

    expect(near.map(({ group }) => group.id)).toEqual(["kolin", "praha", "brno"])
    expect(near[0]!.distanceKm).toBeGreaterThan(20)
    expect(near[0]!.distanceKm).toBeLessThan(30)
  })

  it("shows at most five, and none from a locality the catalog can't place", () => {
    const many = Array.from({ length: 7 }, (_, i) => group(`p${i}`, "l-praha"))
    expect(nearestGroups(many, localities, "cesky-brod")).toHaveLength(5)
    expect(nearestGroups([group("x", "l-unknown")], localities, "cesky-brod")).toEqual([])
  })

  it("nothing without a centre to measure from (Celé Česko)", () => {
    expect(nearestGroups([group("praha", "l-praha")], localities, "cele-cesko")).toEqual([])
  })
})
