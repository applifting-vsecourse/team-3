import { describe, expect, it } from "vitest"

import { withWaitIntent } from "./waitIntent"

describe("withWaitIntent", () => {
  it("keeps a search the page already has (QA-A008)", () => {
    expect(withWaitIntent("/akce/e1")).toBe("/akce/e1?cekat=1")
    expect(withWaitIntent("/akce/e1?topovat=1")).toBe("/akce/e1?topovat=1&cekat=1")
  })
})
