import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { useOpenedVersion } from "@/hooks/useOpenedVersion"

const opened = new Date("2026-12-07T10:00:00.000Z")
const theirs = new Date("2026-12-07T10:05:00.000Z")

describe("useOpenedVersion (review #704)", () => {
  it("keeps the version the form opened with while the query brings a newer one", () => {
    const { result, rerender } = renderHook(({ current }) => useOpenedVersion(current), {
      initialProps: { current: opened },
    })

    // the detail refetched after a 409, or on returning to the tab
    rerender({ current: theirs })

    expect(result.current.opened).toEqual(opened)
  })

  it("waits for the first version, and after our own save takes the next one", () => {
    const { result, rerender } = renderHook(({ current }) => useOpenedVersion(current), {
      initialProps: { current: undefined as Date | undefined },
    })
    expect(result.current.opened).toBeUndefined()

    rerender({ current: opened })
    expect(result.current.opened).toEqual(opened)

    act(() => result.current.renew())
    rerender({ current: theirs })
    expect(result.current.opened).toEqual(theirs)
  })
})
