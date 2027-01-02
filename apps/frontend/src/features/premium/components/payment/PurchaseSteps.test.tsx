import { useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { renderWithRouter } from "@/test/renderWithRouter"

import { PlusDialog } from "@/features/premium/components/plus/PlusDialog"
import type { PlusDialogContext } from "@/features/premium/lib/premiumCopy"

import { PurchaseSteps, type PurchaseStep } from "./PurchaseSteps"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string }).code,
}))

const NB = "\u00a0"
const plans = {
  prices: { plus: 99, plus_year: 990, topping: 49, promotion: 199 },
  plusToppingsPerMonth: 3,
  starterToppings: 3,
  starterPromotions: 1,
  starterMembersOnlyEvents: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 3, plus: 50 },
}
const balance = { starter: 0, fromPlan: 0, purchased: 0, total: 0, refillsAt: null }
const free = {
  plan: "free",
  starterMembersOnlyLeft: 0,
  plusValidUntil: null,
  toppings: balance,
  promotions: balance,
}
const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
const payment = (status: "pending" | "confirmed") => ({
  id: "p1",
  product: "plus",
  amount: 99,
  status,
  eventId: "e1",
  createdAt: "2026-12-31T10:00:00.000Z",
  confirmedAt: status === "confirmed" ? "2026-12-31T10:00:00.000Z" : null,
})

let gateway: "stripe" | "simulated"
let checkoutUrl: string | null
const assign = vi.fn()
beforeEach(() => {
  gateway = "simulated"
  checkoutUrl = null
  assign.mockReset()
  vi.stubGlobal("location", { ...window.location, assign })
  api.get
    .mockReset()
    .mockImplementation((url: string) =>
      answer(url === "plans" ? plans : url === "payments/gateway" ? { gateway } : free),
    )
  api.post
    .mockReset()
    .mockImplementation((url: string) =>
      url === "payments/checkout"
        ? answer({ payment: payment("pending"), checkoutUrl })
        : url === "payments"
          ? answer(payment("pending"))
          : answer({ payment: payment("confirmed"), premium: { ...free, plan: "plus" } }),
    )
})

function Steps({
  context,
  eventId,
  first,
  onPaid,
}: {
  context: PlusDialogContext
  eventId?: string
  first: PurchaseStep
  onPaid?: () => void
}) {
  const [step, setStep] = useState(first)
  return (
    <Dialog open>
      <DialogContent shape="panel">
        <PurchaseSteps
          viewerId="u1"
          step={step}
          onStepChange={(next) => next && setStep(next)}
          context={context}
          eventId={eventId}
          onPaid={onPaid}
        />
      </DialogContent>
    </Dialog>
  )
}

const renderSteps = (props: Parameters<typeof Steps>[0]) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Steps {...props} />
    </QueryClientProvider>,
  )

const payWithCard = async (amount = 99) => {
  await userEvent.type(await screen.findByLabelText("Číslo karty *"), "4242424242424242")
  await userEvent.type(screen.getByLabelText("Platnost *"), "1234")
  await userEvent.type(screen.getByLabelText("CVC *"), "123")
  await userEvent.click(screen.getByRole("button", { name: `Zaplatit ${amount}${NB}Kč` }))
}

describe("PurchaseSteps: where a purchase ends", () => {
  it.each([
    ["topping", "topping"],
    ["promotion", "promotion"],
  ] as const)(
    "without Stripe, Plus from the %s tab is paid with the card and ends on „Zaplaceno“ with its payment and tab",
    async (context, origin) => {
      const onPaid = vi.fn()
      const { router } = await renderSteps({
        context,
        eventId: "e1",
        first: { kind: "pay", product: "plus", back: null },
        onPaid,
      })
      await payWithCard()

      await waitFor(() => expect(router.state.location.pathname).toBe("/zaplaceno"))
      expect(router.state.location.search).toMatchObject({ platba: "p1", odkud: origin })
      // what the page refreshed after a payment before, it still does
      expect(onPaid).toHaveBeenCalledTimes(1)
      expect(api.post).toHaveBeenCalledWith("payments", {
        json: { product: "plus", eventId: "e1" },
      })
    },
  )

  it("Stripe that doesn't answer at the start: the same payment goes to the card, then to „Zaplaceno“", async () => {
    gateway = "stripe"
    const { router } = await renderSteps({
      context: "partners",
      first: { kind: "pay", product: "plus", back: null },
    })
    await payWithCard()

    await waitFor(() => expect(router.state.location.pathname).toBe("/zaplaceno"))
    expect(router.state.location.search).toMatchObject({ platba: "p1", odkud: "partners" })
    // the payment made for Stripe is the one confirmed: no second one
    expect(api.post).not.toHaveBeenCalledWith("payments", expect.anything())
    expect(api.post).toHaveBeenCalledWith("payments/p1/confirm", expect.anything())
    expect(assign).not.toHaveBeenCalled()
  })

  it("the fallback shows the price of the existing payment and waits for a click", async () => {
    gateway = "stripe"
    api.post
      .mockReturnValueOnce(
        answer({
          payment: { ...payment("pending"), amount: 149 },
          checkoutUrl: null,
        }),
      )
      .mockReturnValueOnce(
        answer({
          payment: { ...payment("confirmed"), amount: 149 },
          premium: { ...free, plan: "plus" },
        }),
      )
    const { router } = await renderSteps({
      context: "partners",
      first: { kind: "pay", product: "plus", back: null },
    })

    expect(await screen.findByText(/Pro tuhle platbu platí 149 Kč/)).toBeVisible()
    expect(screen.getByText("149 Kč")).toBeVisible()
    expect(screen.queryByRole("button", { name: /^Zaplatit 99/ })).not.toBeInTheDocument()
    expect(api.post.mock.calls.map(([url]) => url as string)).toEqual(["payments/checkout"])
    await payWithCard(149)
    await waitFor(() => expect(router.state.location.pathname).toBe("/zaplaceno"))
    expect(api.post.mock.calls.map(([url]) => url as string)).toEqual([
      "payments/checkout",
      "payments/p1/confirm",
    ])
  })

  it("with Stripe the step goes straight there, with where it was started", async () => {
    gateway = "stripe"
    checkoutUrl = "https://checkout.stripe.com/c/pay/cs_test_1"
    await renderSteps({
      context: "topping",
      eventId: "e1",
      first: { kind: "pay", product: "topping", back: null },
    })

    await waitFor(() => expect(assign).toHaveBeenCalledWith(checkoutUrl))
    expect(api.post).toHaveBeenCalledWith("payments/checkout", {
      json: { product: "topping", origin: "topping", eventId: "e1" },
    })
  })

  it("over an unsaved form (Jen pro členy) paying opens beside it and starts nothing here", async () => {
    gateway = "stripe"
    const { router } = await renderSteps({
      context: "membersOnly",
      first: { kind: "offer", product: "plus_year" },
    })
    const buy = await screen.findByRole("link", { name: /Pořídit Plus/ })

    expect(buy).toHaveAttribute("target", "_blank")
    expect(buy).toHaveAttribute("rel", "noopener")
    // the address carries the product picked and nothing of the form
    expect(buy.getAttribute("href")).toMatch(/^\/platba\?produkt=plus-rocne$/)
    expect(api.post).not.toHaveBeenCalled()
    expect(router.state.location.pathname).toBe("/")
    expect(assign).not.toHaveBeenCalled()
  })

  it("coming back to the tab with the form checks the payment and reads the plan once", async () => {
    // The form renders PurchaseSteps inside PlusDialog, which owns the focus listener.
    api.post.mockReturnValue(answer({ paid: 1 }))
    await renderWithRouter(
      <PlusDialog
        viewerId="u1"
        context="membersOnly"
        trigger={<Button type="button">Co obsahuje Plus</Button>}
      />,
    )
    await userEvent.click(screen.getByRole("button", { name: "Co obsahuje Plus" }))
    await userEvent.click(await screen.findByRole("link", { name: /Pořídit Plus/ }))
    const asked = () => api.get.mock.calls.filter(([url]) => url === "premium/me").length
    const before = asked()
    expect(api.post).not.toHaveBeenCalled()

    window.dispatchEvent(new Event("focus"))

    await waitFor(() => expect(asked()).toBe(before + 1))
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post.mock.calls[0]?.[0]).toBe("payments/settle-pending")
  })

  it("an ordinary purchase opens no new window", async () => {
    await renderSteps({ context: "partners", first: { kind: "offer", product: "plus" } })

    expect(await screen.findByRole("button", { name: "Pořídit Plus" })).toBeVisible()
    expect(screen.queryByRole("link", { name: /Pořídit Plus/ })).toBeNull()
  })
})
