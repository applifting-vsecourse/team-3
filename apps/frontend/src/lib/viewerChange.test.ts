import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"

import { authKeys } from "@/lib/auth-keys"

import { announceViewerChange, watchViewer } from "./viewerChange"

const session = (id: string) => ({ user: { id } })
const lists = (queryClient: QueryClient) => {
  queryClient.setQueryData(["events", "list", { q: "" }], ["Jdu"])
  queryClient.setQueryData(["groups", "list", { q: "" }], ["Jsi členem"])
}
const hasLists = (queryClient: QueryClient) =>
  queryClient.getQueryData(["events", "list", { q: "" }]) !== undefined &&
  queryClient.getQueryData(["groups", "list", { q: "" }]) !== undefined

let stop = () => undefined as void

afterEach(() => stop())

describe("watchViewer (QA-A294)", () => {
  it("another person's session drops the lists with the previous one's tags", () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(authKeys.session(), session("anna"))
    stop = watchViewer(queryClient)
    lists(queryClient)

    queryClient.setQueryData(authKeys.session(), session("bara"))

    expect(hasLists(queryClient)).toBe(false)
  })

  it.each([
    ["signed out elsewhere", session("anna"), null],
    ["signed in elsewhere", null, session("bara")],
  ])("%s: the lists go too", (_how, before, after) => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(authKeys.session(), before)
    stop = watchViewer(queryClient)
    lists(queryClient)

    queryClient.setQueryData(authKeys.session(), after)

    expect(hasLists(queryClient)).toBe(false)
  })

  it("the same person read again, or the first answer, keeps them", () => {
    const queryClient = new QueryClient()
    stop = watchViewer(queryClient)
    lists(queryClient)

    queryClient.setQueryData(authKeys.session(), session("anna"))
    queryClient.setQueryData(authKeys.session(), session("anna"))

    expect(hasLists(queryClient)).toBe(true)
  })

  it("reads the session again for another tab's change, not for its own (review #697)", async () => {
    const queryClient = new QueryClient()
    const invalidate = vi.spyOn(queryClient, "invalidateQueries")
    stop = watchViewer(queryClient)

    announceViewerChange()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(invalidate).not.toHaveBeenCalled()

    const otherTab = new BroadcastChannel("hobbyhub-auth")
    otherTab.postMessage({ from: "other-tab" })
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1))
    otherTab.close()
  })
})
