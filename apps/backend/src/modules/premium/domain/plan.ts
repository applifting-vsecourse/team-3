import {
  pragueDayOf,
  startOfPragueDay,
} from '@/modules/event/domain/prague-day';
import type { RequestPlan } from '@/modules/friendship/domain/request-limit';

/**
 * Tarify (#354, PO 29. 11.): Free and Plus. Plus is monthly and holds 3 toppings a calendar
 * month in Prague (#69); unused ones don't carry over (Tinder Gold, Bumble Premium alike).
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

/** „2026-11“: the Prague calendar month of the instant, the period of the plan's toppings. */
export const pragueMonthOf = (instant: Date): string =>
  pragueDayOf(instant).slice(0, 7);

/** Prague midnight starting the instant's month. */
export const startOfPragueMonth = (instant: Date): Date =>
  startOfPragueDay(`${pragueMonthOf(instant)}-01`);

/** Prague midnight starting the month after the instant's: when the plan's toppings refill. */
export const startOfNextPragueMonth = (instant: Date): Date => {
  const [year, month] = pragueMonthOf(instant).split('-').map(Number);
  const next = month === 12 ? [year + 1, 1] : [year, month + 1];
  return startOfPragueDay(`${next[0]}-${String(next[1]).padStart(2, '0')}-01`);
};

/**
 * Until when Plus lasts after one more paid month (or `months`, 12 for a year): calendar months
 * from now, or from the end of the period still running (paying early never loses days).
 * 31. 1. + 1 month is the last day of February, not 3. 3.; 29. 2. + 12 months is 28. 2.
 */
export const plusValidUntilAfterPayment = (
  current: Date | null,
  now: Date,
  months = 1,
): Date => {
  const from = current !== null && current > now ? current : now;
  const next = new Date(from.getTime());
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
  ).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
};

/**
 * When the plan's toppings refill: the next Prague month, while Plus still lasts then;
 * null on Free or when Plus ends before it (the profile then says until when Plus lasts).
 */
export const nextRefillAt = (
  plan: Plan,
  plusValidUntil: Date | null,
  now: Date,
): Date | null => {
  if (plan !== 'plus' || plusValidUntil === null) return null;
  const refill = startOfNextPragueMonth(now);
  return plusValidUntil > refill ? refill : null;
};
