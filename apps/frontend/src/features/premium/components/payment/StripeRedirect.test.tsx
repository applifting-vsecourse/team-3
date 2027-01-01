import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { StripeRedirect } from "./StripeRedirect"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
const started = (checkoutUrl: string | null) =>
  answer({
    payment: {
      id: "p1",
      product: "plus",
      amount: 99,
      status: "pending",
      eventId: null,
      createdAt: "2026-12-31T10:00:00.000Z",
      confirmedAt: null,
    },
    checkoutUrl,
  })

const assign = vi.fn()
beforeEach(() => {
  api.post.mockReset()
  assign.mockReset()
  vi.stubGlobal("location", { ...window.location, assign })
})

const renderIt = (onSimulated = vi.fn()) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StripeRedirect
        product="plus"
        origin="partners"
        onSimulated={onSimulated}
      />
    </QueryClientProvider>,
  )
  return onSimulated
}

describe("StripeRedirect", () => {
  it("starts the payment by itself, once, and sends the browser to Stripe", async () => {
    api.post.mockReturnValue(started("https://checkout.stripe.com/c/pay/cs_test_1"))
    const onSimulated = renderIt()
    expect(screen.getByText("Přesměrovávám na platbu…")).toBeVisible()
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_test_1"),
    )
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post).toHaveBeenCalledWith("payments/checkout", {
      json: { product: "plus", origin: "partners" },
    })
    expect(onSimulated).not.toHaveBeenCalled()
  })

  it.each([null, "https://evil.example/pay", "http://checkout.stripe.com/x"])(
    "without Stripe's own address (%s) the same payment goes to the simulated card",
    async (url) => {
      api.post.mockReturnValue(started(url))
      const onSimulated = renderIt()
      await waitFor(() =>
        expect(onSimulated).toHaveBeenCalledWith({ id: "p1", product: "plus", amount: 99 }),
      )
      expect(assign).not.toHaveBeenCalled()
    },
  )

  it("an answer that comes after the step was left redirects nowhere and starts no simulation", async () => {
    let answerLate: (value: unknown) => void = vi.fn()
    api.post.mockReturnValue({
      json: () => new Promise((resolve) => (answerLate = resolve)),
    })
    const onSimulated = vi.fn()
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <StripeRedirect
          product="plus"
          origin="plans"
          onSimulated={onSimulated}
        />
      </QueryClientProvider>,
    )
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    unmount()
    answerLate(await started("https://checkout.stripe.com/c/pay/cs_test_late").json())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(assign).not.toHaveBeenCalled()
    expect(onSimulated).not.toHaveBeenCalled()
  })

  it("two retry clicks before the next render create one new checkout", async () => {
    api.post.mockReturnValueOnce({ json: () => Promise.reject(new Error("offline")) })
    api.post.mockReturnValue(started("https://checkout.stripe.com/c/pay/cs_test_retry"))
    renderIt()
    const retry = await screen.findByRole("button", { name: "Zkusit znovu" })
    fireEvent.click(retry)
    fireEvent.click(retry)
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    expect(api.post).toHaveBeenCalledTimes(2)
  })

  it("a failed start says so and „Zkusit znovu“ starts again", async () => {
    api.post.mockReturnValueOnce({ json: () => Promise.reject(new Error("offline")) })
    api.post.mockReturnValue(started("https://checkout.stripe.com/c/pay/cs_test_2"))
    renderIt()
    await userEvent.click(await screen.findByRole("button", { name: "Zkusit znovu" }))
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    expect(api.post).toHaveBeenCalledTimes(2)
  })
})
