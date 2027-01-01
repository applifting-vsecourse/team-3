import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PartnerFindButton } from "@/features/partners/components/PartnerFindButton"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const deck = (missing: string[]) => ({
  json: () =>
    Promise.resolve({
      items: [],
      nextCursor: null,
      radiusKm: 10,
      missing,
      hidden: false,
      // the daily limit as #473 reports it
      limit: { left: 20, perDay: 20, resetsAt: "2026-11-28T23:00:00.000Z", plan: "free" },
    }),
})

const show = () =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PartnerFindButton viewerId="me" />
    </QueryClientProvider>,
  )

describe("PartnerFindButton under the empty friends (#474)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("leads to Najdi parťáka when the deck can be built", async () => {
    api.get.mockReturnValue(deck([]))
    await show()

    const link = await screen.findByRole("link", { name: "Najdi parťáka" })
    expect(link).toHaveAttribute("href", "/partaci")
    // an empty state's way on is never the page's main button
    expect(link).toHaveAttribute("data-variant", "outline")
    expect(api.get).toHaveBeenCalledWith("partners/suggestions", {
      searchParams: { radiusKm: 10 },
    })
  })

  it("with something missing in the profile it is „Doplnit profil“, to the profile's edit", async () => {
    api.get.mockReturnValue(deck(["locality"]))
    await show()

    expect(await screen.findByRole("link", { name: "Doplnit profil" })).toHaveAttribute(
      "href",
      "/profil/upravit",
    )
    expect(screen.queryByRole("link", { name: "Najdi parťáka" })).not.toBeInTheDocument()
  })

  // review #479: editing the profile doesn't finish the onboarding — a dead end
  it("without the onboarding „Doplnit profil“ leads to the onboarding", async () => {
    api.get.mockReturnValue(deck(["onboarding"]))
    await show()

    expect(await screen.findByRole("link", { name: "Doplnit profil" })).toHaveAttribute(
      "href",
      "/vitej",
    )
  })
})
