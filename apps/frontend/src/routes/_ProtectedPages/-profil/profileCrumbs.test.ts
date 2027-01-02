import { describe, expect, it } from "vitest"

import { FRIENDS_CRUMBS, PROFILE_CRUMBS } from "./profileCrumbs"

describe("the path above the profile's pages", () => {
  it("leads to the profile, Lidé, které znám to its tab Přátelé", () => {
    expect(PROFILE_CRUMBS).toEqual([{ label: "Můj profil", to: "/profil" }])
    expect(FRIENDS_CRUMBS).toEqual([
      { label: "Můj profil", to: "/profil", search: { zalozka: "pratele" } },
    ])
  })
})
