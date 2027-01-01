import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { RecapBanner } from "./RecapBanner"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const show = async (latest: string, years: string[]) => {
  api.get.mockReturnValue({ json: () => Promise.resolve({ months: [latest], years }) })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await renderWithRouter(
    <QueryClientProvider client={client}>
      <RecapBanner viewerId="u1" />
    </QueryClientProvider>,
  )
}

describe("RecapBanner", () => {
  it("offers both December and the whole year in January", async () => {
    await show("2026-12", ["2026"])
    expect(await screen.findByRole("link", { name: "Rok 2026 v kostce" })).toHaveAttribute(
      "href",
      "/mesic-v-kostce/2026",
    )
    expect(screen.getByRole("link", { name: "Otevřít prosinec" })).toHaveAttribute(
      "href",
      "/mesic-v-kostce/2026-12",
    )
    expect(screen.getByRole("link", { name: "Měsíce a roky" })).toHaveAttribute(
      "href",
      "/mesic-v-kostce",
    )
  })

  it.each([
    { latest: "2027-01", years: ["2026"] },
    { latest: "2026-12", years: [] },
  ])(
    "keeps the monthly link alone for $latest without a matching year",
    async ({ latest, years }) => {
      await show(latest, years)
      expect(await screen.findByRole("link", { name: "Otevřít" })).toHaveAttribute(
        "href",
        `/mesic-v-kostce/${latest}`,
      )
      expect(screen.queryByRole("link", { name: /^Rok / })).toBeNull()
    },
  )
})
