import { z } from "zod"

import { paymentSchema, premiumStatusSchema } from "./premiumSchemas"

/** Where the payer can return, including the tab of an event's dialog they left. */
export const CHECKOUT_ORIGINS = [
  "plans",
  "partners",
  "event",
  "topping",
  "promotion",
  "profile",
] as const
export type CheckoutOrigin = (typeof CHECKOUT_ORIGINS)[number]

/** GET /api/payments/gateway — Stripe Checkout in test mode, or the simulated card. */
export const paymentGatewaySchema = z.object({ gateway: z.enum(["stripe", "simulated"]) })

/** POST /api/payments/checkout */
export const startedCheckoutSchema = z.object({
  payment: paymentSchema,
  /** Stripe's page; null: Stripe isn't set up or didn't answer, pay with the simulated card. */
  checkoutUrl: z.string().nullable(),
})
export type StartedCheckout = z.infer<typeof startedCheckoutSchema>

export const SETTLE_STATES = ["paid", "waiting", "cancelled", "failed", "unpaid"] as const
export type SettleState = (typeof SETTLE_STATES)[number]

/** POST /api/payments/:id/settle — where the payment stands, as the server and Stripe know it. */
export const settledPaymentSchema = z.object({
  state: z.enum(SETTLE_STATES),
  payment: paymentSchema,
  premium: premiumStatusSchema,
})
export type SettledPayment = z.infer<typeof settledPaymentSchema>

/** POST /api/payments/settle-pending — how many payments left waiting at Stripe turned out paid. */
export const settledPendingSchema = z.object({ paid: z.number() })

/** /zaplaceno?platba=<id>&odkud=<origin>: which payment to ask about. It grants nothing itself. */
export const paidSearchSchema = z.object({
  platba: z.string().max(64).optional().catch(undefined),
  odkud: z.enum(CHECKOUT_ORIGINS).optional().catch(undefined),
})
export type PaidSearch = z.infer<typeof paidSearchSchema>
