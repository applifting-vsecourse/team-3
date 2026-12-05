import type { Prisma } from '@/generated/prisma/client';
import { wouldOverfill } from '@/modules/event/domain/capacity';
import { notBlockedInGroupWhere } from '@/modules/event/repositories/blocked-group-where';
import { boxAround, distanceKm, type LatLng } from '@/shared/geo/distance';
import type { Plan } from './plan';
import {
  monthlyBalance,
  toppingRefusal,
  type ToppingBalance,
  type ToppingEvent,
  type ToppingRefusal,
} from './topping';

/**
 * Propagace akce (#104, F-78, US-15): a different service from topping (#69). Topping puts the
 * event first in its locality's lists; promoting shows it to the people it fits — the same
 * interest, living near — as „Propagováno“ in „Podle tvých zájmů“ and „Kousek od tebe“ on their
 * home page, and tells them once when it starts. Mainly for an event still missing people
 * (US-15: „organizátor akce, které chybí lidé“), allowed for any public upcoming one.
 */

/** As long as a topping (#69): a weekend's planning, at most until the start. */
export const PROMOTION_DAYS = 3;
/** Promotions in a month of Plus; unused ones don't carry over, like the toppings. */
export const PLUS_PROMOTIONS_PER_MONTH = 1;
/** The okolí: the user's home locality at most this far from the event (the API's 25 km okolí). */
export const PROMOTION_RADIUS_KM = 25;
/** At most this many people hear of one promotion, the nearest first. */
export const PROMOTION_AUDIENCE_CAP = 200;
/** At most one e-mail about a promotion per user in this many days, whoever promotes. */
export const PROMOTION_EMAIL_INTERVAL_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a promotion started now ends: 3 days, or the event's start if sooner. */
export const promotionEndsAt = (now: Date, startsAt: Date): Date =>
  new Date(
    Math.min(now.getTime() + PROMOTION_DAYS * DAY_MS, startsAt.getTime()),
  );

/** Same counts and rules as the toppings' balance (`monthlyBalance`), 1 a month in Plus. */
export const promotionBalance = (counts: {
  plan: Plan;
  usedFromPlanThisMonth: number;
  creditedFromPlanThisMonth: number;
  purchasedPaid: number;
  purchasedUsed: number;
}): ToppingBalance => monthlyBalance(PLUS_PROMOTIONS_PER_MONTH, counts);

export const PROMOTION_REFUSALS = [
  'NOT_ORGANIZER',
  'EVENT_NOT_PUBLISHED',
  'EVENT_STARTED',
  'EVENT_NOT_PUBLIC',
  'ALREADY_RECOMMENDED',
  'EVENT_FULL',
] as const;
export type PromotionRefusal = (typeof PROMOTION_REFUSALS)[number];

/** What the rules need of the event: the topping's facts and who takes its places. */
export type PromotableEvent = Omit<ToppingEvent, 'promotedUntil'> & {
  maxParticipants: number | null;
  offAppCount: number;
  approvedCount: number;
};

/** A promotion running now: started, not over, not given back. */
export const isPromotionRunning = (
  promotion: { startsAt: Date; endsAt: Date; refundedAt: Date | null },
  now: Date,
): boolean =>
  promotion.refundedAt === null &&
  promotion.startsAt <= now &&
  promotion.endsAt > now;

/**
 * Whether the user may promote the event now: the topping's rules (only its organizer, a
 * published public event not started yet — a members-only one has nobody to be recommended
 * to), no promotion of it running, and a place left: a full event is in no section of the home
 * page, so its promotion would be paid for and never seen. A topping doesn't stand in the way:
 * the two are different services and may run together. Null = may.
 */
export const promotionRefusal = (
  event: PromotableEvent,
  runningPromotion: boolean,
  userId: string,
  now: Date,
): PromotionRefusal | null => {
  const refusal: ToppingRefusal | null = toppingRefusal(
    { ...event, promotedUntil: null },
    userId,
    now,
  );
  if (refusal && refusal !== 'ALREADY_PROMOTED') return refusal;
  if (runningPromotion) return 'ALREADY_RECOMMENDED';
  return wouldOverfill(event.maxParticipants, event, 1) ? 'EVENT_FULL' : null;
};

/** What the audience rules need of the event. */
export type PromotedEvent = {
  id: string;
  activityId: string;
  organizerUserId: string;
  lat: number;
  lng: number;
};

/**
 * The people the promotion is for, as a database filter: the event's activity in the profile's
 * interests, the home locality in the box around the okolí (the exact circle is
 * `pickPromotionAudience`), not its organizer, nobody with a place, a request or any other
 * participation in it, nor on its waitlist, never a blocked (superadmin) or deleted account,
 * and never someone the event's group blocked (#63, review #579): they see none of its events.
 */
export const promotionAudienceWhere = (
  event: PromotedEvent,
): Prisma.UserWhereInput => {
  const box = boxAround(event, PROMOTION_RADIUS_KM);
  return {
    id: { not: event.organizerUserId },
    deletedAt: null,
    blockedAt: null,
    interests: { some: { activityId: event.activityId } },
    homeLocality: {
      lat: { gte: box.south, lte: box.north },
      lng: { gte: box.west, lte: box.east },
    },
    participations: { none: { eventId: event.id } },
    waitlists: { none: { eventId: event.id } },
    groupMemberships: {
      none: {
        status: 'blocked',
        group: { events: { some: { id: event.id } } },
      },
    },
  };
};

export type AudienceCandidate = { id: string; home: LatLng };

/**
 * From the box's candidates: those within the okolí, the nearest first (id breaks ties, so the
 * cut is stable), at most `cap`.
 */
export const pickPromotionAudience = <T extends AudienceCandidate>(
  candidates: readonly T[],
  event: LatLng,
  cap: number = PROMOTION_AUDIENCE_CAP,
): T[] =>
  candidates
    .map((candidate) => ({
      candidate,
      km: distanceKm(candidate.home, event),
    }))
    .filter(({ km }) => km <= PROMOTION_RADIUS_KM)
    .sort(
      (a, b) =>
        a.km - b.km ||
        (a.candidate.id < b.candidate.id
          ? -1
          : a.candidate.id > b.candidate.id
            ? 1
            : 0),
    )
    .slice(0, cap)
    .map(({ candidate }) => candidate);

/**
 * The viewer's side of the same rule, for the home page: events promoted right now, of the
 * viewer's interests, in the box around their home, not their own, without their participation
 * or waitlist place. Published, public and upcoming like every public list. The exact circle is
 * `isWithinPromotionRadius`.
 */
export const recommendedEventsWhere = (
  viewer: { id: string; interestActivityIds: string[]; home: LatLng },
  now: Date,
): Prisma.EventWhereInput => {
  const box = boxAround(viewer.home, PROMOTION_RADIUS_KM);
  return {
    status: 'published',
    visibility: 'public',
    startsAt: { gt: now },
    activityId: { in: viewer.interestActivityIds },
    organizerUserId: { not: viewer.id },
    lat: { gte: box.south, lte: box.north },
    lng: { gte: box.west, lte: box.east },
    participations: { none: { userId: viewer.id } },
    waitlist: { none: { userId: viewer.id } },
    // a group that blocked the viewer shows them none of its events (#63)
    AND: [notBlockedInGroupWhere(viewer.id)],
    promotions: {
      some: {
        refundedAt: null,
        startsAt: { lte: now },
        endsAt: { gt: now },
      },
    },
  };
};

export const isWithinPromotionRadius = (home: LatLng, event: LatLng): boolean =>
  distanceKm(home, event) <= PROMOTION_RADIUS_KM;

export type PromotionEmailDecision = 'send' | 'switched-off' | 'weekly-limit';

/**
 * Whether the promotion's e-mail goes to this user: only with „Propagované akce v okolí“ on,
 * and only when no promotion e-mail went (or is going) to them in the last 7 days. The
 * upozornění in the centre goes either way.
 */
export const promotionEmailDecision = (
  lastPromotionEmailAt: Date | null,
  emailRecommendations: boolean,
  now: Date,
): PromotionEmailDecision => {
  if (!emailRecommendations) return 'switched-off';
  if (
    lastPromotionEmailAt !== null &&
    now.getTime() - lastPromotionEmailAt.getTime() <
      PROMOTION_EMAIL_INTERVAL_DAYS * DAY_MS
  ) {
    return 'weekly-limit';
  }
  return 'send';
};
