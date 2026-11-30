import { describe, expect, it } from "vitest"

import type { ActivityCategory, Locality } from "@/lib/catalog/catalogSchemas"

import { toSearchParams } from "@/features/groups/api/groupsQueryOptions"

import { groupsSearchSchema, hasActiveFilters, toGroupFilters } from "./groupsSearch"

const locality = (slug: string): Locality => ({
  id: `l-${slug}`,
  slug,
  name: slug,
  parentId: null,
  lat: 50,
  lng: 14,
})

const teamSports: ActivityCategory = {
  id: "c-tymove-sporty",
  slug: "tymove-sporty",
  name: "Týmové sporty",
  icon: "ball",
  activities: [{ id: "a-florbal", slug: "florbal", name: "Florbal", keywords: [] }],
}

const catalog = { localities: [locality("praha"), locality("praha-9")], categories: [teamSports] }

describe("groupsSearchSchema", () => {
  it("keeps activity and locality, drops anything else", () => {
    expect(
      groupsSearchSchema.parse({
        lokalita: "praha-9",
        aktivita: "florbal",
        obsazenost: "chybi",
      }),
    ).toEqual({ lokalita: "praha-9", aktivita: "florbal", tab: undefined })
  })

  it("keeps the search trimmed and „Jen s nadcházející akcí“ (#535)", () => {
    expect(groupsSearchSchema.parse({ q: "  Vinohrady ", akce: "nadchazejici" })).toMatchObject({
      q: "Vinohrady",
      akce: "nadchazejici",
    })
    // an empty search is no search; too long or an unknown value is dropped, not a 400
    expect(groupsSearchSchema.parse({ q: "   ", akce: "ano" })).toMatchObject({
      q: undefined,
      akce: undefined,
    })
    expect(groupsSearchSchema.parse({ q: "x".repeat(101) }).q).toBeUndefined()
  })

  it("drops a malformed value instead of failing the page", () => {
    expect(groupsSearchSchema.parse({ lokalita: "Praha 9!", kategorie: "hry" })).toEqual({
      lokalita: undefined,
      kategorie: "hry",
      tab: undefined,
    })
  })
})

describe("groupsSearchSchema › tab", () => {
  it("?tab=moje is kept for the redirect to Moje › Skupiny (#304), anything else dropped", () => {
    expect(groupsSearchSchema.parse({ tab: "moje" }).tab).toBe("moje")
    expect(groupsSearchSchema.parse({ tab: "vsechny" }).tab).toBeUndefined()
    expect(groupsSearchSchema.parse({}).tab).toBeUndefined()
  })

  it("the tab is not a filter", () => {
    expect(hasActiveFilters({ tab: "moje" })).toBe(false)
  })
})

describe("hasActiveFilters", () => {
  it("counts what is in the URL, Praha too (#55: no fixed default)", () => {
    expect(hasActiveFilters({})).toBe(false)
    expect(hasActiveFilters({ lokalita: "praha" })).toBe(true)
    expect(hasActiveFilters({ lokalita: "praha-9" })).toBe(true)
    expect(hasActiveFilters({ aktivita: "florbal" })).toBe(true)
    expect(hasActiveFilters({ q: "vinohrady" })).toBe(true)
    expect(hasActiveFilters({ akce: "nadchazejici" })).toBe(true)
  })
})

describe("toGroupFilters", () => {
  it("resolves the URL's slugs to the API's ids", () => {
    expect(toGroupFilters({ lokalita: "praha-9", aktivita: "florbal" }, catalog)).toEqual({
      localityId: "l-praha-9",
      activityIds: ["a-florbal"],
      categoryIds: [],
    })
  })

  it("passes the search and „Jen s nadcházející akcí“ on (#535)", () => {
    expect(toGroupFilters({ q: "vinohrady", akce: "nadchazejici" }, catalog)).toEqual({
      activityIds: [],
      categoryIds: [],
      q: "vinohrady",
      upcoming: true,
    })
  })
})

describe("toSearchParams", () => {
  it("repeats keys for several activities and categories", () => {
    expect(
      toSearchParams({
        localityId: "l-praha",
        activityIds: ["a1", "a2"],
        categoryIds: ["c1"],
      }).toString(),
    ).toBe("localityId=l-praha&activityId=a1&activityId=a2&categoryId=c1")
  })

  it("sends the search and upcoming (#535)", () => {
    expect(
      toSearchParams({
        activityIds: [],
        categoryIds: [],
        q: "vinohrady",
        upcoming: true,
      }).toString(),
    ).toBe("q=vinohrady&upcoming=true")
  })

  it("sends nothing for empty filters", () => {
    expect(toSearchParams({ activityIds: [], categoryIds: [] }).toString()).toBe("")
  })
})
