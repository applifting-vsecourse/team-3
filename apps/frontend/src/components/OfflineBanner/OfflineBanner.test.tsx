import { onlineManager } from "@tanstack/react-query"
import { act, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { OfflineBanner } from "./OfflineBanner"

afterEach(() => onlineManager.setOnline(true))

describe("OfflineBanner (QA-A083)", () => {
  it("says the data may be old while offline, and goes once back online", () => {
    render(<OfflineBanner />)
    expect(screen.queryByRole("status")).toBeNull()

    act(() => onlineManager.setOnline(false))
    expect(screen.getByRole("status")).toHaveTextContent(
      "Nejsi připojený k internetu. Ukazujeme naposledy načtená data.",
    )

    act(() => onlineManager.setOnline(true))
    expect(screen.queryByRole("status")).toBeNull()
  })
})
