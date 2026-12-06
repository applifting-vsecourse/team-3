import { describe, expect, it } from "vitest"

import { initials } from "./initials"

describe("initials", () => {
  it("takes the first letters of up to two words", () => {
    expect(initials("Petra Nováková")).toBe("PN")
    expect(initials("Anna Marie de la Cruz")).toBe("AM")
    expect(initials("Kuba")).toBe("K")
  })

  it("a nickname with the initial of the surname (#346)", () => {
    expect(initials("Petra N.")).toBe("PN")
    expect(initials("Žofie Ř.")).toBe("ŽŘ")
  })

  it("leaves out words that don't start with a letter", () => {
    expect(initials("Admin (Delete in Prod)")).toBe("AI")
    expect(initials("92 Kuba")).toBe("K")
  })

  it("a nickname starting with a digit or an underscore still gets its letter (#346)", () => {
    expect(initials("_kuba")).toBe("K")
    expect(initials("92kuba")).toBe("K")
    expect(initials("Péťa_92")).toBe("P")
  })

  it("keeps an accent typed apart with its letter and capitalises it", () => {
    expect(initials("řehák")).toBe("Ř")
    expect(initials("ďáblík")).toBe("Ď")
  })

  it("gives nothing for no letters at all", () => {
    expect(initials("")).toBe("")
    expect(initials("--")).toBe("")
  })
})
