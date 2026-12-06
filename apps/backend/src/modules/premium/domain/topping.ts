import { isPromotedAt } from '@/modules/event/domain/promoted';
import { PLUS_TOPPINGS_PER_MONTH, type Plan } from './plan';

/**
 * Topování (#69, PO 29. 11.): the event goes on top of the lists for a limited time, at most
 * until it starts. 3 days (the team's proposal in #69): long enough for a weekend's planning,
 * short enough that a topped list keeps changing.
 */
export const TOPPING_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** When a topping started now ends: 3 days, or the event's start if sooner. */
export const toppingEndsAt = (now: Date, startsAt: Date): Date =>
  new Date(Math.min(now.getTime() + TOPPING_DAYS * DAY_MS, startsAt.getTime()));

export type ToppingSource = 'plan' | 'purchased';

/** How many toppings the user has left, and from where. */
export type ToppingBalance = {
  /** Left of this month's 3 in Plus (more with one given back from an earlier month); 0 on Free. */
  fromPlan: number;
  /** Bought one at a time and not used yet; they don't expire. */
  purchased: number;
  total: number;
};

/**
 * The balance from the counts: this month's toppings from the plan that weren't given back,
 * the confirmed payments for a topping, and the bought ones used and not given back.
 *
 * A plan topping given back in a later month than it was used in (used 30. 11., the event
 * cancelled 1. 12.) can't go back to its own month, that one is over: it is added to the
 * month it was given back in (`creditedFromPlanThisMonth`), so December has 4.
 */
export const toppingBalance = (counts: BalanceCounts): ToppingBalance =>
  monthlyBalance(PLUS_TOPPINGS_PER_MONTH, counts);

export type BalanceCounts = {
  plan: Plan;
  usedFromPlanThisMonth: number;
  creditedFromPlanThisMonth: number;
  purchasedPaid: number;
  purchasedUsed: number;
};

/**
 * The rule behind both balances, with the plan's monthly number: 3 toppings (#69), 1 promotion
 * (#104).
 */
export const monthlyBalance = (
  perMonth: number,
  counts: BalanceCounts,
): ToppingBalance => {
  const fromPlan =
    counts.plan === 'plus'
      ? Math.max(
          0,
          perMonth +
            counts.creditedFromPlanThisMonth -
            counts.usedFromPlanThisMonth,
        )
      : 0;
  const purchased = Math.max(0, counts.purchasedPaid - counts.purchasedUsed);
  return { fromPlan, purchased, total: fromPlan + purchased };
};

/** The plan's first: they expire at the month's end, the bought ones don't. */
export const pickToppingSource = (
  balance: ToppingBalance,
): ToppingSource | null =>
  balance.fromPlan > 0 ? 'plan' : balance.purchased > 0 ? 'purchased' : null;

export const TOPPING_REFUSALS = [
  'NOT_ORGANIZER',
  'EVENT_NOT_PUBLISHED',
  'EVENT_STARTED',
  'EVENT_NOT_PUBLIC',
  'ALREADY_PROMOTED',
] as const;
export type ToppingRefusal = (typeof TOPPING_REFUSALS)[number];

export type ToppingEvent = {
  organizerUserId: string;
  status: string;
  visibility: string;
  startsAt: Date;
  promotedUntil: Date | null;
};

/**
 * Whether the user may top the event now: only its organizer (not a group's other admins —
 * the topping is paid from one person's plan), a published public event that hasn't started and
 * isn't topped already. A members-only or link-only event never shows in the lists a topping
 * lifts, so a paid topping would do nothing there. Null = may.
 */
export const toppingRefusal = (
  event: ToppingEvent,
  userId: string,
  now: Date,
): ToppingRefusal | null => {
  if (event.organizerUserId !== userId) return 'NOT_ORGANIZER';
  if (event.status !== 'published') return 'EVENT_NOT_PUBLISHED';
  if (event.startsAt <= now) return 'EVENT_STARTED';
  if (event.visibility !== 'public') return 'EVENT_NOT_PUBLIC';
  if (isPromotedAt(event, now)) return 'ALREADY_PROMOTED';
  return null;
};
