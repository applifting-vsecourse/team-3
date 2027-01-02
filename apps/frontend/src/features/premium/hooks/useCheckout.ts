import { useEffect, useRef } from "react"
import { queryOptions, useMutation } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import {
  paymentGatewaySchema,
  settledPaymentSchema,
  settledPendingSchema,
  startedCheckoutSchema,
  type CheckoutOrigin,
  type SettledPayment,
} from "@/features/premium/api/checkoutSchemas"
import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import type { Payment, Product } from "@/features/premium/api/premiumSchemas"
import { isStripeCheckoutUrl, type OpenCheckout } from "@/features/premium/lib/checkout"

/** GET /api/payments/gateway: whether „Zaplatit“ leads to Stripe or to the simulated card. */
export const paymentGatewayQueryOptions = () =>
  queryOptions({
    queryKey: [...premiumKeys.all(), "gateway"] as const,
    queryFn: async () => paymentGatewaySchema.parse(await api.get("payments/gateway").json()),
    staleTime: 5 * 60 * 1000,
  })

/** Every question about one payment; the check of the waiting ones keeps out of its way. */
export const SETTLE_KEY = ["payments", "settle"] as const

/** How often „Zaplaceno“ asks again while Stripe hasn't confirmed, and for how long. */
export const SETTLE_POLL_MS = 3000
export const SETTLE_POLL_LIMIT = 20

/** Answers and failures alike: during an outage the page must stop asking by itself too. */
export const settleChecks = (state?: { dataUpdateCount: number; errorUpdateCount: number }) =>
  state ? state.dataUpdateCount + state.errorUpdateCount : 0

/**
 * POST /api/payments/:id/settle: the server asks Stripe and confirms the payment once. While
 * it answers „waiting“ the page asks again by itself, a minute at most; then „Zkontrolovat
 * znovu“ is left. Asking again never gives anything twice.
 */
export const settledPaymentQueryOptions = (paymentId: string, viewerId: string) =>
  queryOptions({
    // outside the premium keys: refreshing the plan must not ask Stripe again
    queryKey: [...SETTLE_KEY, paymentId, viewerId] as const,
    queryFn: async (): Promise<SettledPayment> =>
      settledPaymentSchema.parse(
        await api.post(`payments/${encodeURIComponent(paymentId)}/settle`).json(),
      ),
    refetchInterval: (query) =>
      query.state.data?.state === "waiting" && settleChecks(query.state) < SETTLE_POLL_LIMIT
        ? SETTLE_POLL_MS
        : false,
    staleTime: Infinity,
    retry: false,
  })

/** A simulation always pays this one payment at its own price, including after a retry. */
export type PendingPayment = Pick<Payment, "id" | "product" | "amount">

/** What starting a payment at Stripe ended with. */
export type CheckoutStart =
  | ({ kind: "redirect" } & OpenCheckout)
  /** Stripe isn't there: the same pending payment is paid with the simulated card. */
  | { kind: "simulated"; payment: PendingPayment }

/**
 * POST /api/payments/checkout makes the pending payment with the server's price and Stripe's
 * page for it. Only Stripe's own address counts as a redirect; anything else, or no address,
 * is the simulated card for that same payment. It sends the browser nowhere itself: whoever
 * started it does, and only while still on the screen.
 */
export function useStartCheckout() {
  return useMutation({
    mutationFn: async (input: {
      product: Product
      eventId?: string
      origin: CheckoutOrigin
    }): Promise<CheckoutStart> => {
      const { product, eventId, origin } = input
      const started = startedCheckoutSchema.parse(
        await api
          .post("payments/checkout", { json: { product, origin, ...(eventId ? { eventId } : {}) } })
          .json(),
      )
      const { id, amount } = started.payment
      return isStripeCheckoutUrl(started.checkoutUrl)
        ? { kind: "redirect", paymentId: id, url: started.checkoutUrl }
        : { kind: "simulated", payment: { id, amount, product } }
    },
  })
}

/**
 * POST /api/payments/settle-pending, once per sign-in: a payment made at Stripe whose return
 * the payer never saw (the window was closed) is confirmed by the server the usual way. It
 * names no payment and grants nothing itself.
 */
export const pendingPaymentsQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: ["payments", "settle-pending", viewerId] as const,
    queryFn: async () =>
      // Three sequential eight-second checks can outlive the default HTTP timeout.
      settledPendingSchema.parse(
        await api.post("payments/settle-pending", { timeout: 30_000 }).json(),
      ),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

/** A late answer may update the plan but must not take the payer away from another page. */
export function useCheckoutVisible() {
  const isOnScreen = useRef(false)
  useEffect(() => {
    isOnScreen.current = true
    return () => {
      isOnScreen.current = false
    }
  }, [])
  return isOnScreen
}
