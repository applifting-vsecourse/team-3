import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { FormToppingOffer } from "@/features/premium/components/FormToppingOffer"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const plans = {
  prices: { plus: 99, topping: 49, promotion: 199 },
  plusToppingsPerMonth: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 20, plus: 50 },
}

describe("FormToppingOffer (N15b)", () => {
  it("says what topping does and costs, with the API's prices, and leads to Plus", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve(plans) })
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <FormToppingOffer isEnabled />
      </QueryClientProvider>,
    )

    const offer = await screen.findByRole("region", { name: "Chceš, aby ji vidělo víc lidí?" })
    expect(offer).toHaveTextContent(
      "Po zveřejnění ji můžeš topovat: 3 dny bude první v seznamu akcí ve své lokalitě a na úvodní stránce.",
    )
    expect(offer).toHaveTextContent(/Jedno topování 49\sKč, s Plus máš 3 každý měsíc\./)
    expect(screen.getByRole("link", { name: "Co umí Plus" })).toHaveAttribute("href", "/tarify")
  })

  it("nothing while the paid plan is off", async () => {
    api.get.mockClear()
    const { container } = await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <FormToppingOffer isEnabled={false} />
      </QueryClientProvider>,
    )

    expect(container).toBeEmptyDOMElement()
    expect(api.get).not.toHaveBeenCalled()
  })
})
