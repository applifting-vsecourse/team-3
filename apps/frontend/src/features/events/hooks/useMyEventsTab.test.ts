import { renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import { useMyEventsTab } from "@/features/events/hooks/useMyEvents"
import type { MyEventsTabName } from "@/features/events/lib/myEvents"
import { aMyEvent } from "@/features/events/test/anEvent"

type Data = { events?: MyEvent[]; isPending: boolean; isFetching?: boolean }
type Props = { urlTab?: MyEventsTabName; attending: Data; organizing: Data }

const loading: Data = { isPending: true }
const loaded = (events: MyEvent[]): Data => ({ events, isPending: false })
const withRequests = loaded([aMyEvent({ id: "o1", pendingRequests: 1 })])
const noRequests = loaded([aMyEvent({ id: "o1", pendingRequests: 0 })])
const going = loaded([aMyEvent({ id: "a1" })])

const renderTab = (initialProps: Props) =>
  renderHook(
    ({ urlTab, attending, organizing }: Props) => useMyEventsTab(urlTab, attending, organizing),
    { initialProps },
  )

describe("useMyEventsTab (#188)", () => {
  it("is undefined while loading — no Přihlášen before Pořádám — then picks", () => {
    const { result, rerender } = renderTab({ attending: loading, organizing: loading })
    expect(result.current).toBeUndefined()

    rerender({ attending: going, organizing: withRequests })
    expect(result.current).toBe("poradam")
  })

  it("keeps the tab it picked when a refetch changes the requests", () => {
    const { result, rerender } = renderTab({ attending: going, organizing: withRequests })
    expect(result.current).toBe("poradam")

    // the request was decided elsewhere; a live refresh brings Pořádám without it
    rerender({ attending: going, organizing: noRequests })
    expect(result.current).toBe("poradam")
  })

  it("and the other way: requests arriving later don't pull the user off Přihlášen", () => {
    const { result, rerender } = renderTab({ attending: going, organizing: noRequests })
    expect(result.current).toBe("prihlasen")

    rerender({ attending: going, organizing: withRequests })
    expect(result.current).toBe("prihlasen")
  })

  it("waits for a remembered list to load again: a request came or was decided since", () => {
    const arrived = renderTab({
      attending: { ...going, isFetching: true },
      organizing: { ...noRequests, isFetching: true },
    })
    expect(arrived.result.current).toBeUndefined()
    arrived.rerender({ attending: going, organizing: withRequests })
    expect(arrived.result.current).toBe("poradam")

    const decided = renderTab({
      attending: going,
      organizing: { ...withRequests, isFetching: true },
    })
    expect(decided.result.current).toBeUndefined()
    decided.rerender({ attending: going, organizing: noRequests })
    expect(decided.result.current).toBe("prihlasen")
  })

  it("the tab in the URL wins, whatever waits", () => {
    const { result, rerender } = renderTab({
      urlTab: "prihlasen",
      attending: going,
      organizing: withRequests,
    })
    expect(result.current).toBe("prihlasen")

    // even while still loading
    rerender({ urlTab: "poradam", attending: loading, organizing: loading })
    expect(result.current).toBe("poradam")
  })

  it("Proběhlé only from the URL; without it, never picked (#367)", () => {
    const { result, rerender } = renderTab({
      urlTab: "probehle",
      attending: going,
      organizing: withRequests,
    })
    expect(result.current).toBe("probehle")

    // without the URL's tab, the one picked for the visit: Pořádám with its requests, not history
    rerender({ attending: going, organizing: withRequests })
    expect(result.current).toBe("poradam")
    // nothing to go to, nothing to run: Přihlášen, not the history
    const fresh = renderTab({ attending: loaded([]), organizing: loaded([]) })
    expect(fresh.result.current).toBe("prihlasen")
  })

  it("without the URL's tab again (the navigation's „Moje akce“), back to the one picked", () => {
    const { result, rerender } = renderTab({
      urlTab: "prihlasen",
      attending: going,
      organizing: withRequests,
    })
    rerender({ attending: going, organizing: noRequests })
    expect(result.current).toBe("poradam")
  })
})
