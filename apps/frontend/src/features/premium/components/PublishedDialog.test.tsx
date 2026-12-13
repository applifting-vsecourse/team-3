import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PublishedDialog } from "@/features/premium/components/PublishedDialog"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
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
}

const status = (plan: "free" | "plus", total: number) => ({
  plan,
  plusValidUntil: null,
  toppings: { fromPlan: plan === "plus" ? total : 0, purchased: 0, total, refillsAt: null },
  promotions: { fromPlan: 0, purchased: 0, total: 0, refillsAt: null },
})
/** GET /api/premium/plans and /api/premium/me, as the URL asks. */
const serve = (me: unknown) =>
  api.get.mockImplementation((url: string) => ({
    json: () => Promise.resolve(url === "premium/me" ? me : plans),
  }))

const renderDialog = (onTop?: () => void) =>
  renderWithRouter(
    <QueryClientProvider client={new QueryClient()}>
      <PublishedDialog
        viewerId="jakub"
        isOpen
        onClose={() => undefined}
        share={<button type="button">Sdílet odkaz</button>}
        onTop={onTop}
      />
    </QueryClientProvider>,
  )

describe("PublishedDialog (N26)", () => {
  it("„Akce je venku“: share it, and topping with its price from the API", async () => {
    serve(status("free", 0))
    const onTop = vi.fn()
    await renderDialog(onTop)

    const dialog = screen.getByRole("dialog", { name: "Akce je venku" })
    expect(within(dialog).getByRole("button", { name: "Sdílet odkaz" })).toBeInTheDocument()
    await userEvent.click(await within(dialog).findByRole("button", { name: /^Topovat za 49/ }))
    expect(onTop).toHaveBeenCalledOnce()
    expect(dialog).toHaveTextContent("Když se do 2 dnů nenaplní, můžeš ji topovat – 3 dny první")
  })

  it("with toppings left (Plus): topping without a price (review #599)", async () => {
    serve(status("plus", 3))
    const onTop = vi.fn()
    await renderDialog(onTop)

    const dialog = screen.getByRole("dialog", { name: "Akce je venku" })
    await userEvent.click(await within(dialog).findByRole("button", { name: "Topovat akci" }))
    expect(onTop).toHaveBeenCalledOnce()
    expect(within(dialog).queryByRole("button", { name: /Kč/ })).not.toBeInTheDocument()
  })

  it("without topping (the plan off, not the organizer's to top): only sharing", async () => {
    api.get.mockClear()
    await renderDialog()

    const dialog = screen.getByRole("dialog", { name: "Akce je venku" })
    expect(dialog).toHaveTextContent("Pošli odkaz partě. Akci najdeš v Moje akce › Pořádám.")
    expect(within(dialog).queryByRole("button", { name: /Topovat/ })).not.toBeInTheDocument()
    expect(api.get).not.toHaveBeenCalled()
  })
})
