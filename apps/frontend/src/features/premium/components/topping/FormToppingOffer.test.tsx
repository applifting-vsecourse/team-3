import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { FormToppingOffer } from "./FormToppingOffer"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const plans = {
  prices: { plus: 99, plus_year: 990, topping: 49, promotion: 199 },
  plusToppingsPerMonth: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 20, plus: 50 },
  starterToppings: 3,
  starterPromotions: 1,
  starterMembersOnlyEvents: 3,
}

const status = (plan: "free" | "plus", total: number, starter = 0) => ({
  plan,
  plusValidUntil: null,
  toppings: {
    fromPlan: plan === "plus" ? total : 0,
    starter,
    purchased: 0,
    total: total + starter,
    refillsAt: null,
  },
  promotions: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
  starterMembersOnlyLeft: 0,
})
/** GET /api/premium/plans and /api/premium/me, as the URL asks. */
const serve = (me: unknown) =>
  api.get.mockImplementation((url: string) => ({
    json: () => Promise.resolve(url === "premium/me" ? me : plans),
  }))

describe("FormToppingOffer (N15b)", () => {
  it("says what topping does and costs, with the API's prices, and opens Plus in place", async () => {
    serve(status("free", 0))
    const { router } = await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <input aria-label="Název rozepsané akce" />
        <FormToppingOffer
          viewerId="jakub"
          isEnabled
        />
      </QueryClientProvider>,
    )

    const offer = await screen.findByRole("region", { name: "Chceš, aby ji vidělo víc lidí?" })
    expect(offer).toHaveTextContent(
      "Po zveřejnění ji můžeš topovat. Až 3 dny bude mezi prvními v seznamu akcí ve své lokalitě a na úvodní stránce.",
    )
    expect(offer).toHaveTextContent(/Jedno topování 49\sKč, s Plus máš 3 každý měsíc\./)
    await userEvent.type(screen.getByLabelText("Název rozepsané akce"), "Večerní běh")
    // a dialog over the form: nothing typed is lost, /tarify opens beside it
    await userEvent.click(screen.getByRole("button", { name: "Co umí Plus" }))
    expect(await screen.findByRole("dialog", { name: "HobbyHub Plus" })).toBeInTheDocument()
    const pay = await screen.findByRole("link", { name: /^Pořídit Plus/ })
    expect(pay).toHaveAttribute("target", "_blank")
    expect(pay).toHaveAttribute("rel", "noopener")
    expect(pay).toHaveAttribute("href", "/platba?produkt=plus")
    await userEvent.click(pay)
    expect(api.post).not.toHaveBeenCalled()
    expect(router.state.location.pathname).toBe("/")
    expect(screen.getByLabelText("Název rozepsané akce")).toHaveValue("Večerní běh")
    expect(await screen.findByRole("link", { name: /^Všechny tarify/ })).toHaveAttribute(
      "target",
      "_blank",
    )
  })

  it("Plus arriving under the open dialog doesn't tear it away", async () => {
    serve(status("free", 0))
    const client = new QueryClient()
    await renderWithRouter(
      <QueryClientProvider client={client}>
        <FormToppingOffer
          viewerId="jakub"
          isEnabled
        />
      </QueryClientProvider>,
    )
    await userEvent.click(await screen.findByRole("button", { name: "Co umí Plus" }))

    serve(status("plus", 3))
    await act(() => client.invalidateQueries())

    expect(await screen.findByText(/Zbývají 3 topování/)).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "HobbyHub Plus" })).toBeInTheDocument()
  })

  it("with Plus: how many toppings are left, no price and no way to Plus (review #599)", async () => {
    serve(status("plus", 2))
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <FormToppingOffer
          viewerId="jakub"
          isEnabled
        />
      </QueryClientProvider>,
    )

    const offer = await screen.findByRole("region", { name: "Chceš, aby ji vidělo víc lidí?" })
    expect(offer).toHaveTextContent(
      "Po zveřejnění ji můžeš topovat. Až 3 dny bude mezi prvními v seznamu akcí ve své lokalitě a na úvodní stránce. Zbývají 2 topování.",
    )
    expect(offer).not.toHaveTextContent(/Kč/)
    expect(screen.queryByRole("button", { name: "Co umí Plus" })).not.toBeInTheDocument()
  })

  it("with free toppings: how many and no price, the way to Plus stays", async () => {
    serve(status("free", 0, 3))
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <FormToppingOffer
          viewerId="jakub"
          isEnabled
        />
      </QueryClientProvider>,
    )

    const offer = await screen.findByRole("region", { name: "Chceš, aby ji vidělo víc lidí?" })
    expect(offer).toHaveTextContent("na úvodní stránce. Máš 3 topování zdarma.")
    expect(offer).not.toHaveTextContent(/Kč/)
    expect(screen.getByRole("button", { name: "Co umí Plus" })).toBeInTheDocument()
  })

  it("nothing while the paid plan is off", async () => {
    api.get.mockClear()
    const { container } = await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <FormToppingOffer
          viewerId="jakub"
          isEnabled={false}
        />
      </QueryClientProvider>,
    )

    expect(container).toBeEmptyDOMElement()
    expect(api.get).not.toHaveBeenCalled()
  })
})
