import { describe, expect, it } from "vitest"

import { blockConsequences, cancelHint, type BlockPreview } from "@/features/admin/lib/blockUser"

const quiet: BlockPreview = {
  name: "Marek Dvořák",
  upcomingEvents: 0,
  signedUp: 0,
  groups: [],
  openReports: 0,
}

describe("blockConsequences (#71, Figma S-02b „Co se stane“)", () => {
  it("someone with nothing else: only the sign-out", () => {
    expect(blockConsequences(quiet)).toEqual([
      "Marek Dvořák se odhlásí všude a znovu se nepřihlásí, profil zmizí.",
    ])
  })

  it("reports, events and a group, each counted in Czech", () => {
    expect(
      blockConsequences({
        ...quiet,
        openReports: 4,
        upcomingEvents: 2,
        signedUp: 23,
        groups: [{ id: "g1", name: "Běžci investoři", members: 41 }],
      }),
    ).toEqual([
      "Marek Dvořák se odhlásí všude a znovu se nepřihlásí, profil zmizí.",
      "4 otevřená nahlášení na profil a na nadcházející akce se vyřídí.",
      "Pořádá 2 nadcházející akce (přihlášených: 23) a spravuje skupinu Běžci investoři (členů: 41).",
    ])
  })

  it("one event nobody signed up for, several groups", () => {
    expect(
      blockConsequences({
        ...quiet,
        openReports: 5,
        upcomingEvents: 1,
        groups: [
          { id: "g1", name: "A", members: 1 },
          { id: "g2", name: "B", members: 2 },
          { id: "g3", name: "C", members: 3 },
        ],
      }).slice(1),
    ).toEqual([
      "5 otevřených nahlášení na profil a na nadcházející akce se vyřídí.",
      "Pořádá 1 nadcházející akci a spravuje skupiny A (členů: 1), B (členů: 2) a C (členů: 3).",
    ])
  })
})

describe("blockConsequences – reports without upcoming events", () => {
  it("only the profile's reports: says so", () => {
    expect(
      blockConsequences({
        ...quiet,
        openReports: 1,
        groups: [{ id: "g1", name: "A", members: 1 }],
      })[1],
    ).toBe("1 otevřené nahlášení na profil se vyřídí.")
  })
})

describe("cancelHint", () => {
  it("says who gets the e-mail only when someone does", () => {
    expect(cancelHint(23)).toBe(
      "e-mail o zrušení dostanou všichni přihlášení (23 lidí). Zrušení se s odblokováním nevrátí.",
    )
    expect(cancelHint(0)).toBe("zrušení se s odblokováním nevrátí.")
  })
})
