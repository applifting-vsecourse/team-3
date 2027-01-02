import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { OnboardingWizard } from "./OnboardingWizard"

describe("OnboardingWizard", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json([]))),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it("covers a phone's whole screen: the shape's height limit would leave a strip of the page", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <OnboardingWizard
          viewerId="u1"
          renderProfile={() => null}
          onFinish={vi.fn()}
        />
      </QueryClientProvider>,
    )

    const guide = screen.getByRole("dialog")
    expect(guide).toHaveClass("h-dvh", "max-h-none")
    expect(guide.className).not.toMatch(/(?:^| )max-h-\[/)
  })
})
