import { z } from "zod"

/**
 * What the simulated payment sells (#354): a month or a year of Plus, one topping (#69) or one
 * promotion (#104).
 */
export const PRODUCTS = ["plus", "plus_year", "topping", "promotion"] as const
export type Product = (typeof PRODUCTS)[number]

export const PLANS = ["free", "plus"] as const
export type Plan = (typeof PLANS)[number]

/** GET /api/plans — public, for /tarify. */
export const plansSchema = z.object({
  /** Kč: a month of Plus, a year of Plus (12 calendar months), one topping, one promotion. */
  prices: z.object({
    plus: z.number(),
    plus_year: z.number(),
    topping: z.number(),
    promotion: z.number(),
  }),
  plusToppingsPerMonth: z.number(),
  toppingDays: z.number(),
  /** Promotion (#104): 1 a month in Plus, 3 days, the okolí in km, at most this many people told. */
  plusPromotionsPerMonth: z.number(),
  promotionDays: z.number(),
  promotionRadiusKm: z.number(),
  promotionAudienceCap: z.number(),
  friendRequestsPerDay: z.object({ free: z.number(), plus: z.number() }),
  /** Free for every account at the start, once: they don't expire and don't refill. */
  starterToppings: z.number(),
  starterPromotions: z.number(),
  /** A group's members-only events an account founds without Plus, in total. */
  starterMembersOnlyEvents: z.number(),
})
export type Plans = z.infer<typeof plansSchema>

/** Where a used topping or promotion came from, in the order they go. */
const creditSourceSchema = z.enum(["plan", "starter", "purchased"])
export type CreditSource = z.infer<typeof creditSourceSchema>

const toppingBalanceSchema = z.object({
  /** Left of this month's toppings in Plus. */
  fromPlan: z.number(),
  /** Left of the free ones from the start; they go after the plan's, before the bought ones. */
  starter: z.number(),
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
  /** Promotions (#104), the same shape as the toppings. */
  promotions: toppingBalanceSchema,
  /** Members-only events left without Plus; the same number while Plus runs and after it. */
  starterMembersOnlyLeft: z.number(),
})
export type PremiumStatus = z.infer<typeof premiumStatusSchema>

export const paymentSchema = z.object({
  id: z.string(),
  product: z.enum(PRODUCTS),
  amount: z.number(),
  status: z.enum(["pending", "confirmed", "rejected"]),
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
  source: creditSourceSchema,
  toppings: toppingBalanceSchema,
})
export type Topped = z.infer<typeof toppedSchema>

export const PROMOTION_REFUSALS = [
  "NOT_ORGANIZER",
  "EVENT_NOT_PUBLISHED",
  "EVENT_STARTED",
  "EVENT_NOT_PUBLIC",
  "ALREADY_RECOMMENDED",
  "EVENT_FULL",
] as const
export type PromotionRefusal = (typeof PROMOTION_REFUSALS)[number]

/** GET /api/events/:id/promotion — what the organizer's dialog shows (#104). */
export const promotionStateSchema = z.object({
  refusal: z.enum(PROMOTION_REFUSALS).nullable(),
  recommendedUntil: z.coerce.date().nullable(),
  endsAtIfPromotedNow: z.coerce.date().nullable(),
  promotions: toppingBalanceSchema,
  plan: z.enum(PLANS),
})
export type PromotionState = z.infer<typeof promotionStateSchema>

/** POST /api/events/:id/promotion */
export const promotedSchema = z.object({
  recommendedUntil: z.coerce.date(),
  source: creditSourceSchema,
  promotions: toppingBalanceSchema,
})
export type Promoted = z.infer<typeof promotedSchema>
