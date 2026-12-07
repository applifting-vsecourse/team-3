import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PartnerEntry } from "@/features/partners/components/PartnerEntry"
import { PartnersPage } from "@/features/partners/components/PartnersPage"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))

describe("/partaci (#84)", () => {
  it("has the band, the okolí in the URL's hands and the deck", async () => {
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve({
          items: [],
          nextCursor: null,
          radiusKm: 25,
          missing: [],
          hidden: false,
          limit: { left: 20, perDay: 20, resetsAt: "2026-11-28T23:00:00.000Z", plan: "free" },
        }),
    })
    const onRadiusChange = vi.fn()
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <PartnersPage
          viewerId="jana"
          viewerName="Jana Nová"
          radiusKm={25}
          onRadiusChange={onRadiusChange}
        />
      </QueryClientProvider>,
    )

    const title = screen.getByRole("heading", { level: 1, name: "Najdi parťáka" })
    // the section keyword's dark text would vanish on the dark band
    expect(title.querySelector(".highlight-keyword")).toBeNull()
    expect(screen.getByRole("radio", { name: "+25 km" })).toHaveAttribute("aria-checked", "true")
    await userEvent.click(screen.getByRole("radio", { name: "+50 km" }))
    expect(onRadiusChange).toHaveBeenCalledWith(50)
    expect(
      await screen.findByRole("heading", { name: "V okolí 25 km teď nikdo další není." }),
    ).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("partners/suggestions", { searchParams: { radiusKm: 25 } })
    // on a phone too, under the deck (QA-A053)
    const howItWorks = screen.getByRole("heading", { name: "Jak to funguje" }).closest("aside")
    expect(howItWorks).not.toHaveClass("max-md:hidden")
    expect(howItWorks).toHaveClass("max-md:order-last")
  })

  it("Můj profil leads there", async () => {
    await renderWithRouter(<PartnerEntry />)

    expect(screen.getByRole("link", { name: "Najdi parťáka" })).toHaveAttribute("href", "/partaci")
    expect(screen.getByText("Lidi z okolí se stejnými koníčky.")).toBeInTheDocument()
  })
})
