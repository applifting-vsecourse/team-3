import { isRedirect } from "@tanstack/react-router"
import { describe, expect, it } from "vitest"

import { Route } from "./akce.$eventId.sprava"

/** What the old management route throws for a location. */
const redirectOf = (hash: string) => {
  const beforeLoad = Route.options.beforeLoad as unknown as (context: unknown) => unknown
  try {
    beforeLoad({ params: { eventId: "e1" }, location: { pathname: "/akce/e1/sprava", hash } })
  } catch (thrown) {
    return thrown
  }
  throw new Error("no redirect")
}

describe("/akce/:id/sprava (#557)", () => {
  it("sends an old link to the detail's „Správa akce“, replacing the history entry", () => {
    const thrown = redirectOf("")

    expect(isRedirect(thrown)).toBe(true)
    expect((thrown as { options: unknown }).options).toMatchObject({
      to: "/akce/$eventId",
      params: { eventId: "e1" },
      hash: "sprava",
      replace: true,
    })
  })

  it("keeps the anchor an old link carries", () => {
    const thrown = redirectOf("zadosti")

    expect((thrown as { options: unknown }).options).toMatchObject({
      to: "/akce/$eventId",
      hash: "zadosti",
    })
  })
})
