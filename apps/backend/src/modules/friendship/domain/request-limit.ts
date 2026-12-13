/**
 * New friendship requests a day (#84): each one tells a person, in the centre and by e-mail
 * (#86), and the module has no other protection against repeated requests (README). Counted
 * from Prague midnight; a request sent again counts again, accepting someone's request never.
 * Hinge gives 8 likes a day for free; 20 leaves room for people one really knows.
 *
 * Ready for the paid plan (#473, B-071): the plan raises the limit, it never removes it —
 * the limit is spam protection first.
 */
export const REQUEST_PLANS = ['free', 'plus'] as const;
export type RequestPlan = (typeof REQUEST_PLANS)[number];

/** The plan without a paid month of Plus, and everybody's while PREMIUM_ENABLED is off (#354). */
export const DEFAULT_REQUEST_PLAN: RequestPlan = 'free';

const REQUESTS_PER_DAY: Record<RequestPlan, number> = { free: 20, plus: 50 };

/**
 * The paywall of Najdi parťáka (#354): with the paid plans on, Free adds this many people a day
 * from the deck and the rest needs Plus. A request from a profile or an invite, and accepting one,
 * is never counted here (#473) — those only meet the spam limit above.
 */
export const FREE_DECK_REQUESTS_PER_DAY = 3;

/** The deck's daily quota of the plan; null where there is none (Plus, or the paid plans off). */
export function deckRequestQuota(
  plan: RequestPlan,
  isPremiumEnabled: boolean,
): number | null {
  return isPremiumEnabled && plan === 'free'
    ? FREE_DECK_REQUESTS_PER_DAY
    : null;
}

/** The one place the daily limit comes from: profile, deck and invite alike. */
export function dailyRequestLimit(plan: RequestPlan): number {
  return REQUESTS_PER_DAY[plan];
}

/** The highest limit any plan has, for the API docs. */
export const MAX_DAILY_REQUEST_LIMIT = Math.max(
  ...REQUEST_PLANS.map(dailyRequestLimit),
);

/** Where today's limit stands, as the API gives it (`limit` in Najdi parťáka). */
export type FriendRequestLimit = {
  /** „Dnes ještě 5 přidání“: never below zero. */
  left: number;
  perDay: number;
  /** The next Prague midnight, ISO: when `left` is `perDay` again. */
  resetsAt: string;
  plan: RequestPlan;
};

/**
 * Today's limit from the requests sent since Prague midnight. In the deck (`deck` given) the
 * quota of the plan, where it has one, is the number shown: „Dnes ještě 2 přidání“ of 3.
 */
export function friendRequestLimit(
  sentToday: number,
  plan: RequestPlan,
  resetsAt: Date,
  deck?: { sentToday: number; quota: number | null },
): FriendRequestLimit {
  const overall = dailyRequestLimit(plan);
  const quota = deck?.quota ?? null;
  const perDay = quota === null ? overall : Math.min(overall, quota);
  const left =
    quota === null
      ? overall - sentToday
      : Math.min(overall - sentToday, quota - (deck?.sentToday ?? 0));
  return {
    left: Math.max(0, left),
    perDay,
    resetsAt: resetsAt.toISOString(),
    plan,
  };
}
