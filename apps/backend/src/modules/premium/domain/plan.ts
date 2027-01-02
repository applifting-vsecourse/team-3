import {
  addPragueMonths,
  pragueDayOf,
} from '@/modules/event/domain/prague-day';
import type { RequestPlan } from '@/modules/friendship/domain/request-limit';

/**
 * Tarify: Free and Plus. Plus holds 3 toppings a month, counted from the day it was bought;
 * unused ones don't carry over (Tinder Gold, Bumble Premium alike).
 * A topping can also be bought one at a time, without Plus.
 */
export const PLANS = ['free', 'plus'] as const satisfies readonly RequestPlan[];
export type Plan = (typeof PLANS)[number];

/**
 * What the simulated payment sells: a month of Plus, a year of Plus (#354), one topping, or one
 * promotion (#104).
 */
export const PRODUCTS = ['plus', 'plus_year', 'topping', 'promotion'] as const;
export type Product = (typeof PRODUCTS)[number];

/**
 * Kč, whole crowns, by the team's pricing model. A promotion reaches up to 200 people with an
 * upozornění, so it costs more than a topping. A month of Plus costs more than one promotion and
 * less than what it holds bought one by one. A year costs ten months („2 měsíce zdarma“, as
 * Spotify, Strava and Duolingo price theirs). A payment keeps the amount it was created with.
 */
export const PRICES: Record<Product, number> = {
  plus: 149,
  plus_year: 1490,
  topping: 49,
  promotion: 99,
};

/** Toppings in a month of Plus (PO 29. 11.). */
export const PLUS_TOPPINGS_PER_MONTH = 3;

/**
 * The Payment row's type (schema `PaymentType`). `subscription` is a month of Plus,
 * `subscription_year` a year of it; `promotion` is a topping (its name stayed from B-070); a
 * promotion of an event (#104) is `event_promotion`.
 */
export type PaymentType =
  'subscription' | 'subscription_year' | 'promotion' | 'event_promotion';

export const PAYMENT_TYPE_OF: Record<Product, PaymentType> = {
  plus: 'subscription',
  plus_year: 'subscription_year',
  topping: 'promotion',
  promotion: 'event_promotion',
};

const PRODUCT_OF: Record<PaymentType, Product> = {
  subscription: 'plus',
  subscription_year: 'plus_year',
  promotion: 'topping',
  event_promotion: 'promotion',
};

export const productOf = (type: PaymentType): Product => PRODUCT_OF[type];

/** How many calendar months of Plus a confirmed payment adds: 1, 12, or none (a topping). */
export const plusMonthsOf = (type: PaymentType): number =>
  type === 'subscription' ? 1 : type === 'subscription_year' ? 12 : 0;

/**
 * The user's plan at the moment: Plus while a paid month lasts. With the paid plan switched off
 * (`PREMIUM_ENABLED=false`) everybody is on Free, whatever was paid before.
 */
export const planOf = (
  plusValidUntil: Date | null,
  now: Date,
  isPremiumEnabled: boolean,
): Plan =>
  isPremiumEnabled && plusValidUntil !== null && plusValidUntil > now
    ? 'plus'
    : 'free';

/** The user's Plus: since when it runs without a break and until when it is paid. */
export type PlusSubscription = { startedAt: Date; validUntil: Date };

/**
 * Until when Plus lasts after one more paid month (or `months`, 12 for a year): calendar months
 * from now, or from the end of the period still running (paying early never loses days).
 */
export const plusValidUntilAfterPayment = (
  current: Date | null,
  now: Date,
  months = 1,
): Date =>
  addPragueMonths(current !== null && current > now ? current : now, months);

/**
 * Plus after a payment. Extended while it still runs, it keeps its start, so its toppings refill
 * on the same day of the month as before; bought anew, it starts now.
 */
export const plusAfterPayment = (
  current: PlusSubscription | null,
  now: Date,
  months: number,
): PlusSubscription => ({
  startedAt:
    current !== null && current.validUntil > now ? current.startedAt : now,
  validUntil: plusValidUntilAfterPayment(
    current?.validUntil ?? null,
    now,
    months,
  ),
});

/** How many whole months of Plus have passed since it started. */
const plusMonthsPassed = (startedAt: Date, now: Date): number => {
  const [fromYear, fromMonth] = pragueDayOf(startedAt).split('-').map(Number);
  const [year, month] = pragueDayOf(now).split('-').map(Number);
  const months = (year - fromYear) * 12 + month - fromMonth;
  // this calendar month's refill may still be ahead
  return Math.max(
    0,
    addPragueMonths(startedAt, months) > now ? months - 1 : months,
  );
};

/**
 * When the running month of Plus began: what the plan holds is counted from then. Each month is
 * counted from the start of Plus, not from the previous refill, so 31. 1. → 28. 2. → 31. 3.
 * Without Plus nothing comes from the plan, whatever the period is.
 */
export const planPeriodStart = (
  subscription: PlusSubscription | null,
  now: Date,
): Date =>
  subscription === null
    ? now
    : addPragueMonths(
        subscription.startedAt,
        plusMonthsPassed(subscription.startedAt, now),
      );

/** When the plan's toppings and promotions refill; both null on Free. */
export type PlanRefill = {
  /** The next refill, while Plus is paid beyond it. */
  refillsAt: Date | null;
  /** Plus ends first: when they would refill if it was extended. */
  refillsIfExtendedAt: Date | null;
};

/** The next refill: a month of Plus after the last one (`planPeriodStart`). */
export const planRefill = (
  plan: Plan,
  subscription: PlusSubscription | null,
  now: Date,
): PlanRefill => {
  if (plan !== 'plus' || subscription === null) {
    return { refillsAt: null, refillsIfExtendedAt: null };
  }
  const { startedAt, validUntil } = subscription;
  const refill = addPragueMonths(
    startedAt,
    plusMonthsPassed(startedAt, now) + 1,
  );
  // ending exactly then, the paid months are used up
  return validUntil > refill
    ? { refillsAt: refill, refillsIfExtendedAt: null }
    : { refillsAt: null, refillsIfExtendedAt: refill };
};
