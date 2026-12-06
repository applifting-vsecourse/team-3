import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PublishedDialog } from "@/features/premium/components/PublishedDialog"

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

const renderDialog = (onTop?: () => void) =>
  renderWithRouter(
    <QueryClientProvider client={new QueryClient()}>
      <PublishedDialog
        isOpen
        onClose={() => undefined}
        share={<button type="button">Sdílet odkaz</button>}
        onTop={onTop}
      />
    </QueryClientProvider>,
  )

describe("PublishedDialog (N26)", () => {
  it("„Akce je venku“: share it, and topping with its price from the API", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve(plans) })
    const onTop = vi.fn()
    await renderDialog(onTop)

    const dialog = screen.getByRole("dialog", { name: "Akce je venku" })
    expect(within(dialog).getByRole("button", { name: "Sdílet odkaz" })).toBeInTheDocument()
    await userEvent.click(await within(dialog).findByRole("button", { name: /^Topovat za 49/ }))
    expect(onTop).toHaveBeenCalledOnce()
    expect(dialog).toHaveTextContent("Když se do 2 dnů nenaplní, můžeš ji topovat – 3 dny první")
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
