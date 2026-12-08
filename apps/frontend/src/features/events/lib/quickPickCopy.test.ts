import { describe, expect, it } from "vitest"

import { pickOptionDescription } from "@/features/events/lib/quickPickCopy"

// a Wednesday: the weekend is 24.–25. 10.
const now = new Date("2026-10-21T10:00:00Z")
const praha3 = { localityName: "Praha 3", isWholeCountry: false, okoli: undefined, now }

describe("pickOptionDescription (#349, Figma A-02r)", () => {
  it("„Všechny akce“ names where the list is", () => {
    expect(pickOptionDescription(undefined, praha3)).toBe(
      "Všechny nadcházející akce v lokalitě Praha 3",
    )
    expect(pickOptionDescription(undefined, { ...praha3, okoli: "25" })).toBe(
      "Všechny nadcházející akce v lokalitě Praha 3 a okolí do 25 km",
    )
    expect(
      pickOptionDescription(undefined, {
        ...praha3,
        localityName: undefined,
        isWholeCountry: true,
      }),
    ).toBe("Všechny nadcházející akce v celém Česku")
  })

  it("„Tento víkend“ gives its days", () => {
    expect(pickOptionDescription("tento-vikend", praha3)).toBe("So 24. – Ne 25. 10.")
  })

  it("„Kousek od tebe“ measures from the locality's centre", () => {
    expect(pickOptionDescription("kousek-od-tebe", praha3)).toBe(
      "Nejblíž ke středu lokality Praha 3",
    )
  })

  it("the others read as the landing page's sections", () => {
    expect(pickOptionDescription("tady-chybis", praha3)).toBe(
      "Těmhle akcím ještě chybí lidi do minima",
    )
    expect(pickOptionDescription("podle-zajmu", praha3)).toBe(
      "Aktivity z tvého profilu a z akcí, na které chodíš",
    )
    expect(pickOptionDescription("od-hodnocenych", praha3)).toBe(
      "Pořádají je lidi a skupiny s průměrem aspoň 4,5 z nejméně 3 hodnocení",
    )
  })
})
