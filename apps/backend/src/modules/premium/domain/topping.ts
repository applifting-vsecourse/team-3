import { isPromotedAt } from '@/modules/event/domain/promoted';
import { PLUS_TOPPINGS_PER_MONTH, type Plan } from './plan';
import { STARTER_TOPPINGS } from './starter';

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

export const TOPPING_SOURCES = ['plan', 'starter', 'purchased'] as const;
export type ToppingSource = (typeof TOPPING_SOURCES)[number];

/** How many toppings the user has left, and from where. */
export type ToppingBalance = {
  /** Left of this month of Plus's 3 (more with one given back from an earlier month); 0 on Free. */
  fromPlan: number;
  /** Left of those every account gets once, for free; they don't expire. */
  starter: number;
  /** Bought one at a time and not used yet; they don't expire. */
  purchased: number;
  total: number;
};

/**
 * The balance from the counts: the plan's toppings of the running month of Plus (from the day it
 * was bought, `planPeriodStart`) that weren't given back,
 * the starter ones and the bought ones used and not given back, and the confirmed payments for
 * a topping.
 *
 * A plan topping given back in a later month than it was used in (Plus refills on the 22nd, used
 * 21. 11., the event cancelled 23. 11.) can't go back to its own month, that one is over: it is
 * added to the month it was given back in (`creditedFromPlanThisMonth`), which then has 4.
 */
export const toppingBalance = (counts: BalanceCounts): ToppingBalance =>
  creditBalance(
    { perMonth: PLUS_TOPPINGS_PER_MONTH, starter: STARTER_TOPPINGS },
    counts,
  );

export type BalanceCounts = {
  plan: Plan;
  usedFromPlanThisMonth: number;
  creditedFromPlanThisMonth: number;
  starterUsed: number;
  purchasedPaid: number;
  purchasedUsed: number;
};

/**
 * The rule behind both balances, the toppings' and the promotions': `perMonth` is what a month
 * of Plus holds, `starter` what every account gets once.
 */
export const creditBalance = (
  { perMonth, starter: starterTotal }: { perMonth: number; starter: number },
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
  const starter = Math.max(0, starterTotal - counts.starterUsed);
  const purchased = Math.max(0, counts.purchasedPaid - counts.purchasedUsed);
  return {
    fromPlan,
    starter,
    purchased,
    total: fromPlan + starter + purchased,
  };
};

/**
 * The plan's first, they expire at the month's end; then the starter ones, so nobody spends what
 * they paid for while something free is left.
 */
export const pickToppingSource = (
  balance: ToppingBalance,
): ToppingSource | null => {
  if (balance.fromPlan > 0) return 'plan';
  if (balance.starter > 0) return 'starter';
  return balance.purchased > 0 ? 'purchased' : null;
};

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
