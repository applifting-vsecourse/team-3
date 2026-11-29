import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it } from "vitest"

import { dropViewerScopedLists } from "./dropViewerScopedLists"

// review #523: the lists carry the viewer's tags; another person must not see them
describe("dropViewerScopedLists", () => {
  it("drops the event and group lists, keeps the rest", () => {
    const client = new QueryClient()
    client.setQueryData(["events", "list", { lokalita: "praha" }], [{ id: "e1" }])
    client.setQueryData(["groups", "list", {}], [{ id: "g1" }])
    client.setQueryData(["catalog"], { localities: [] })

    dropViewerScopedLists(client)

    expect(client.getQueryData(["events", "list", { lokalita: "praha" }])).toBeUndefined()
    expect(client.getQueryData(["groups", "list", {}])).toBeUndefined()
    expect(client.getQueryData(["catalog"])).toEqual({ localities: [] })
  })
})
