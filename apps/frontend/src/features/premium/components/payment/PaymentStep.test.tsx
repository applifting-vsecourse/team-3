import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Dialog, DialogContent } from "@/components/ui/dialog"
import { renderWithRouter } from "@/test/renderWithRouter"

import { PaymentStep } from "./PaymentStep"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string }).code,
}))

const NB = " "
const plans = {
  prices: { plus: 149, plus_year: 1490, topping: 49, promotion: 199 },
  plusToppingsPerMonth: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 3, plus: 50 },
  starterToppings: 3,
  starterPromotions: 1,
  starterMembersOnlyEvents: 3,
}
const balance = { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null }
const free = {
  plan: "free",
  plusValidUntil: null,
  toppings: balance,
  promotions: balance,
  starterMembersOnlyLeft: 0,
}
const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })

beforeEach(() => {
  api.get
    .mockReset()
    .mockImplementation((url: string) => (url === "plans" ? answer(plans) : answer(free)))
  // the payment never answers: the step stays pending
  api.post.mockReset().mockReturnValue({ json: () => new Promise(() => undefined) })
})

describe("PaymentStep: the payment inside the dialog (Figma T-04p)", () => {
  it("while paying, Měsíčně / Ročně can't be switched: the payment is for the period picked (review #727)", async () => {
    await renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <Dialog open>
          <DialogContent shape="panel">
            <PaymentStep
              viewerId="u1"
              product="plus"
              onBack={vi.fn()}
              onPaid={vi.fn()}
              // opened straight from the topping dialog: the period is picked here
              onPlusProductChange={vi.fn()}
            />
          </DialogContent>
        </Dialog>
      </QueryClientProvider>,
    )

    expect(await screen.findByRole("radio", { name: `Ročně · 1${NB}490${NB}Kč` })).toBeEnabled()
    await userEvent.type(screen.getByLabelText("Číslo karty *"), "4242424242424242")
    await userEvent.type(screen.getByLabelText("Platnost *"), "1234")
    await userEvent.type(screen.getByLabelText("CVC *"), "123")
    await userEvent.click(screen.getByRole("button", { name: `Zaplatit 149${NB}Kč` }))

    await waitFor(() =>
      expect(screen.getByRole("radio", { name: `Ročně · 1${NB}490${NB}Kč` })).toBeDisabled(),
    )
    expect(screen.getByRole("radio", { name: "Měsíčně" })).toBeDisabled()
  })
})
