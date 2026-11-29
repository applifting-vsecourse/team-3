import { z } from "zod"

/** What the simulated payment sells (#354): a month of Plus or one topping (#69). */
export const PRODUCTS = ["plus", "topping"] as const
export type Product = (typeof PRODUCTS)[number]

export const PLANS = ["free", "plus"] as const
export type Plan = (typeof PLANS)[number]

/** GET /api/plans — public, for /tarify. */
export const plansSchema = z.object({
  prices: z.object({ plus: z.number(), topping: z.number() }),
  plusToppingsPerMonth: z.number(),
  toppingDays: z.number(),
  friendRequestsPerDay: z.object({ free: z.number(), plus: z.number() }),
})
export type Plans = z.infer<typeof plansSchema>

const toppingBalanceSchema = z.object({
  /** Left of this month's toppings in Plus. */
  fromPlan: z.number(),
  /** Bought one at a time; they don't expire. */
  purchased: z.number(),
  total: z.number(),
  /** When the plan's toppings refill (1st of the next Prague month); null on Free or when Plus ends first. */
  refillsAt: z.coerce.date().nullable(),
})
export type ToppingBalance = z.infer<typeof toppingBalanceSchema>

/** GET /api/premium/me — Můj profil. */
export const premiumStatusSchema = z.object({
  plan: z.enum(PLANS),
  plusValidUntil: z.coerce.date().nullable(),
  toppings: toppingBalanceSchema,
})
export type PremiumStatus = z.infer<typeof premiumStatusSchema>

export const paymentSchema = z.object({
  id: z.string(),
  product: z.enum(PRODUCTS),
  amount: z.number(),
  status: z.enum(["pending", "confirmed"]),
  eventId: z.string().nullable(),
  createdAt: z.coerce.date(),
  confirmedAt: z.coerce.date().nullable(),
})
export type Payment = z.infer<typeof paymentSchema>

/** POST /api/payments/:id/confirm */
export const confirmedPaymentSchema = z.object({
  payment: paymentSchema,
  premium: premiumStatusSchema,
})

export const TOPPING_REFUSALS = [
  "NOT_ORGANIZER",
  "EVENT_NOT_PUBLISHED",
  "EVENT_STARTED",
  "EVENT_NOT_PUBLIC",
  "ALREADY_PROMOTED",
] as const
export type ToppingRefusal = (typeof TOPPING_REFUSALS)[number]

/** GET /api/events/:id/topping — what the organizer's dialog shows (#69). */
export const toppingStateSchema = z.object({
  refusal: z.enum(TOPPING_REFUSALS).nullable(),
  promotedUntil: z.coerce.date().nullable(),
  endsAtIfToppedNow: z.coerce.date().nullable(),
  toppings: toppingBalanceSchema,
  plan: z.enum(PLANS),
})
export type ToppingState = z.infer<typeof toppingStateSchema>

/** POST /api/events/:id/topping */
export const toppedSchema = z.object({
  promotedUntil: z.coerce.date(),
  source: z.enum(["plan", "purchased"]),
  toppings: toppingBalanceSchema,
})
export type Topped = z.infer<typeof toppedSchema>
