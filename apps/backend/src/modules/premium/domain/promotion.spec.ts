import { notBlockedInGroupWhere } from '@/modules/event/repositories/blocked-group-where';
import { boxAround } from '@/shared/geo/distance';
import {
  isPromotionRunning,
  isWithinPromotionRadius,
  pickPromotionAudience,
  PROMOTION_AUDIENCE_CAP,
  promotionAudienceWhere,
  promotionBalance,
  promotionEmailDecision,
  promotionEndsAt,
  promotionRefusal,
  recommendedEventsWhere,
} from './promotion';
import { STARTER_PROMOTIONS } from './starter';

const now = new Date('2026-11-29T10:00:00.000Z');
const inDays = (days: number): Date =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
// Praha 3; 0.1° of latitude is ~11 km
const PRAHA_3 = { lat: 50.0833, lng: 14.45 };

describe('promotionEndsAt (#104)', () => {
  it('3 days, never after the event starts', () => {
    expect(promotionEndsAt(now, inDays(10))).toEqual(inDays(3));
    expect(promotionEndsAt(now, inDays(1))).toEqual(inDays(1));
  });
});

describe('promotionBalance', () => {
  const counts = {
    usedFromPlanThisMonth: 0,
    creditedFromPlanThisMonth: 0,
    starterUsed: STARTER_PROMOTIONS,
    purchasedPaid: 0,
    purchasedUsed: 0,
  };

  it('Plus: 1 a month, plus the bought ones', () => {
    expect(
      promotionBalance({ ...counts, plan: 'plus', purchasedPaid: 2 }),
    ).toEqual({ fromPlan: 1, starter: 0, purchased: 2, total: 3 });
    expect(
      promotionBalance({ ...counts, plan: 'plus', usedFromPlanThisMonth: 1 }),
    ).toEqual({ fromPlan: 0, starter: 0, purchased: 0, total: 0 });
  });

  it('one given back from the month before counts to this one, as the toppings do', () => {
    expect(
      promotionBalance({
        ...counts,
        plan: 'plus',
        usedFromPlanThisMonth: 1,
        creditedFromPlanThisMonth: 1,
      }),
    ).toEqual({ fromPlan: 1, starter: 0, purchased: 0, total: 1 });
  });

  it('every account starts with its free one, kept beside Plus', () => {
    expect(
      promotionBalance({ ...counts, plan: 'free', starterUsed: 0 }),
    ).toEqual({
      fromPlan: 0,
      starter: STARTER_PROMOTIONS,
      purchased: 0,
      total: STARTER_PROMOTIONS,
    });
    expect(
      promotionBalance({ ...counts, plan: 'plus', starterUsed: 0 }),
    ).toMatchObject({ fromPlan: 1, starter: STARTER_PROMOTIONS });
  });

  it('Free with the free one used: only the bought ones not used yet', () => {
    expect(
      promotionBalance({
        ...counts,
        plan: 'free',
        purchasedPaid: 1,
        purchasedUsed: 1,
      }),
    ).toEqual({ fromPlan: 0, starter: 0, purchased: 0, total: 0 });
  });
});

describe('promotionRefusal', () => {
  const event = {
    organizerUserId: 'org',
    status: 'published',
    visibility: 'public',
    startsAt: inDays(5),
    maxParticipants: 8,
    offAppCount: 1,
    approvedCount: 3,
  };

  it('the organizer of a public upcoming event may', () => {
    expect(promotionRefusal(event, false, 'org', now)).toBeNull();
  });

  it('as topping: only the organizer, published, ahead, public', () => {
    expect(promotionRefusal(event, false, 'eva', now)).toBe('NOT_ORGANIZER');
    expect(
      promotionRefusal({ ...event, status: 'cancelled' }, false, 'org', now),
    ).toBe('EVENT_NOT_PUBLISHED');
    expect(
      promotionRefusal({ ...event, startsAt: now }, false, 'org', now),
    ).toBe('EVENT_STARTED');
    expect(
      promotionRefusal({ ...event, visibility: 'members' }, false, 'org', now),
    ).toBe('EVENT_NOT_PUBLIC');
  });

  it('not a full one, which no section would show; one without a maximum never fills', () => {
    const full = { ...event, approvedCount: 7 };
    expect(promotionRefusal(full, false, 'org', now)).toBe('EVENT_FULL');
    // a running promotion is still shown as such
    expect(promotionRefusal(full, true, 'org', now)).toBe(
      'ALREADY_RECOMMENDED',
    );
    expect(
      promotionRefusal({ ...full, maxParticipants: null }, false, 'org', now),
    ).toBeNull();
  });

  it('one promotion at a time; a topping doesn’t stand in the way', () => {
    expect(promotionRefusal(event, true, 'org', now)).toBe(
      'ALREADY_RECOMMENDED',
    );
  });
});

describe('isPromotionRunning', () => {
  it('started, not over, not given back', () => {
    const running = { startsAt: now, endsAt: inDays(1), refundedAt: null };
    expect(isPromotionRunning(running, now)).toBe(true);
    expect(isPromotionRunning(running, inDays(1))).toBe(false);
    expect(isPromotionRunning({ ...running, refundedAt: now }, now)).toBe(
      false,
    );
  });
});

describe('promotionAudienceWhere (#104)', () => {
  const event = {
    id: 'e1',
    activityId: 'a-volejbal',
    organizerUserId: 'org',
    ...PRAHA_3,
  };

  it('the interest, the box around the okolí, not the organizer nor anyone in the event', () => {
    const box = boxAround(PRAHA_3, 25);
    expect(promotionAudienceWhere(event)).toEqual({
      id: { not: 'org' },
      deletedAt: null,
      blockedAt: null,
      interests: { some: { activityId: 'a-volejbal' } },
      homeLocality: {
        lat: { gte: box.south, lte: box.north },
        lng: { gte: box.west, lte: box.east },
      },
      // going, waiting for approval, rejected, left: they know the event already
      participations: { none: { eventId: 'e1' } },
      waitlists: { none: { eventId: 'e1' } },
      // #63: nobody the event's group blocked
      groupMemberships: {
        none: {
          status: 'blocked',
          group: { events: { some: { id: 'e1' } } },
        },
      },
    });
  });
});

describe('pickPromotionAudience', () => {
  const at = (
    id: string,
    dLat: number,
  ): { id: string; home: { lat: number; lng: number } } => ({
    id,
    home: { lat: PRAHA_3.lat + dLat, lng: PRAHA_3.lng },
  });

  it('only within 25 km, the nearest first', () => {
    const picked = pickPromotionAudience(
      [at('far', 0.3), at('mid', 0.1), at('near', 0.01), at('edge', 0.22)],
      PRAHA_3,
    );
    // 0.3° is ~33 km: out
    expect(picked.map(({ id }) => id)).toEqual(['near', 'mid', 'edge']);
  });

  it(`at most ${PROMOTION_AUDIENCE_CAP}, the nearest kept, ties by id`, () => {
    const many = Array.from({ length: 250 }, (_, i) =>
      at(`u${String(i).padStart(3, '0')}`, i * 0.0001),
    );
    const picked = pickPromotionAudience(many, PRAHA_3);
    expect(picked).toHaveLength(PROMOTION_AUDIENCE_CAP);
    expect(picked[0].id).toBe('u000');
    expect(picked[picked.length - 1].id).toBe('u199');
    expect(
      pickPromotionAudience([at('b', 0), at('a', 0)], PRAHA_3).map(
        ({ id }) => id,
      ),
    ).toEqual(['a', 'b']);
  });
});

describe('recommendedEventsWhere (the viewer’s side, the home page)', () => {
  it('running promotions of the viewer’s interests around their home, not theirs, not joined', () => {
    const box = boxAround(PRAHA_3, 25);
    expect(
      recommendedEventsWhere(
        { id: 'u1', interestActivityIds: ['a1'], home: PRAHA_3 },
        now,
      ),
    ).toEqual({
      status: 'published',
      visibility: 'public',
      startsAt: { gt: now },
      activityId: { in: ['a1'] },
      organizerUserId: { not: 'u1' },
      lat: { gte: box.south, lte: box.north },
      lng: { gte: box.west, lte: box.east },
      participations: { none: { userId: 'u1' } },
      waitlist: { none: { userId: 'u1' } },
      AND: [notBlockedInGroupWhere('u1')],
      promotions: {
        some: { refundedAt: null, startsAt: { lte: now }, endsAt: { gt: now } },
      },
    });
  });

  it('the exact okolí', () => {
    expect(
      isWithinPromotionRadius(PRAHA_3, { lat: PRAHA_3.lat + 0.2, lng: 14.45 }),
    ).toBe(true);
    expect(
      isWithinPromotionRadius(PRAHA_3, { lat: PRAHA_3.lat + 0.3, lng: 14.45 }),
    ).toBe(false);
  });
});

describe('promotionEmailDecision: at most one a week, only with the switch on', () => {
  it('never sent: send', () => {
    expect(promotionEmailDecision(null, true, now)).toBe('send');
  });

  it('within 7 days of the last one: not again', () => {
    expect(promotionEmailDecision(inDays(-6.9), true, now)).toBe(
      'weekly-limit',
    );
    expect(promotionEmailDecision(now, true, now)).toBe('weekly-limit');
  });

  it('7 days after the last one: again', () => {
    expect(promotionEmailDecision(inDays(-7), true, now)).toBe('send');
  });

  it('„Promované akce v okolí“ off: never', () => {
    expect(promotionEmailDecision(null, false, now)).toBe('switched-off');
  });
});
