import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, screen, waitFor } from "@testing-library/react"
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
  prices: { plus: 99, plus_year: 990, topping: 49, promotion: 199 },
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
  api.post.mockReset()
})

describe("PaymentStep: the payment inside the dialog (Figma T-04p)", () => {
  it.each(["click", "two submits"])(
    "a delayed payment starts once and locks navigation (%s)",
    async (action) => {
      const onBack = vi.fn()
      const onPaid = vi.fn()
      let finish: () => void = () => undefined
      const payment = {
        id: "p1",
        product: "plus",
        amount: 99,
        status: "pending",
        eventId: null,
        createdAt: "2026-12-31T10:00:00.000Z",
        confirmedAt: null,
      }
      api.post.mockReturnValueOnce(answer(payment)).mockReturnValueOnce({
        json: () =>
          new Promise((resolve) => {
            finish = () =>
              resolve({
                payment: { ...payment, status: "confirmed", confirmedAt: payment.createdAt },
                premium: { ...free, plan: "plus" },
              })
          }),
      })
      await renderWithRouter(
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <Dialog open>
            <DialogContent shape="panel">
              <PaymentStep
                viewerId="u1"
                product="plus"
                onBack={onBack}
                onPaid={onPaid}
                // opened straight from the topping dialog: the period is picked here
                onPlusProductChange={vi.fn()}
              />
            </DialogContent>
          </Dialog>
        </QueryClientProvider>,
      )

      expect(await screen.findByRole("radio", { name: `Ročně · 990${NB}Kč` })).toBeEnabled()
      await userEvent.type(screen.getByLabelText("Číslo karty *"), "4242424242424242")
      await userEvent.type(screen.getByLabelText("Platnost *"), "1234")
      await userEvent.type(screen.getByLabelText("CVC *"), "123")
      if (action === "click") {
        await userEvent.click(screen.getByRole("button", { name: `Zaplatit 99${NB}Kč` }))
      } else {
        const form = screen.getByRole("form", { name: "Platba kartou" })
        fireEvent.submit(form)
        fireEvent.submit(form)
      }
      await waitFor(() => expect(api.post).toHaveBeenCalled())
      expect(api.post.mock.calls.filter(([url]) => url === "payments")).toHaveLength(1)

      await waitFor(() =>
        expect(screen.getByRole("radio", { name: `Ročně · 990${NB}Kč` })).toBeDisabled(),
      )
      expect(screen.getByRole("radio", { name: "Měsíčně" })).toBeDisabled()
      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
      const back = screen.getByRole("button", { name: "Zpět" })
      expect(back).toBeDisabled()
      await userEvent.click(back)
      expect(onBack).not.toHaveBeenCalled()
      expect(onPaid).not.toHaveBeenCalled()
      finish()
      await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1))
      expect(onPaid).toHaveBeenCalledWith(expect.objectContaining({ paymentId: "p1" }))
      expect(api.post).toHaveBeenCalledTimes(2)
    },
  )
})
