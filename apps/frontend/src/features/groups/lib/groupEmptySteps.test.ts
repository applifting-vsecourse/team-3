import { describe, expect, it } from "vitest"

import { groupEmptySteps } from "./groupEmptySteps"

describe("groupEmptySteps (#371)", () => {
  it("speaks of requests in a closed group, of joining in a public one", () => {
    expect(groupEmptySteps("closed")[1]).toBe(
      "Neveřejná skupina: každá žádost o členství se objeví tady a schválíš ji.",
    )
    expect(groupEmptySteps("public")[1]).toBe("Kdo se ke skupině přidá, objeví se tady.")
  })
})
