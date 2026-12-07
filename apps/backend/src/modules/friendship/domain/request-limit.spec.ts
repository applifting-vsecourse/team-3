import {
  dailyRequestLimit,
  deckRequestQuota,
  FREE_DECK_REQUESTS_PER_DAY,
  friendRequestLimit,
  MAX_DAILY_REQUEST_LIMIT,
} from './request-limit';

const midnight = new Date('2026-11-28T23:00:00.000Z');

describe('dailyRequestLimit (#473)', () => {
  it('free 20, plus 50: the plan raises the limit, never removes it', () => {
    expect(dailyRequestLimit('free')).toBe(20);
    expect(dailyRequestLimit('plus')).toBe(50);
    expect(MAX_DAILY_REQUEST_LIMIT).toBe(50);
  });
});

describe('friendRequestLimit (#473)', () => {
  it('what is left of the plan’s limit, with the next Prague midnight', () => {
    expect(friendRequestLimit(15, 'free', midnight)).toEqual({
      left: 5,
      perDay: 20,
      resetsAt: '2026-11-28T23:00:00.000Z',
      plan: 'free',
    });
    expect(friendRequestLimit(15, 'plus', midnight).left).toBe(35);
  });

  it('never below zero', () => {
    expect(friendRequestLimit(25, 'free', midnight).left).toBe(0);
  });
});

describe('deckRequestQuota (#354)', () => {
  it('Free gets 3 a day from Najdi parťáka while the paid plans are on; Plus and the plans off have no quota', () => {
    expect(deckRequestQuota('free', true)).toBe(FREE_DECK_REQUESTS_PER_DAY);
    expect(FREE_DECK_REQUESTS_PER_DAY).toBe(3);
    expect(deckRequestQuota('plus', true)).toBeNull();
    expect(deckRequestQuota('free', false)).toBeNull();
  });

  it('in the deck the quota is what is shown, and the spam limit still caps it', () => {
    expect(
      friendRequestLimit(5, 'free', midnight, { sentToday: 1, quota: 3 }),
    ).toMatchObject({ left: 2, perDay: 3, plan: 'free' });
    // two adds from profiles today: the deck still has its 3
    expect(
      friendRequestLimit(2, 'free', midnight, { sentToday: 0, quota: 3 }).left,
    ).toBe(3);
    // the spam limit used up elsewhere ends the deck's quota too
    expect(
      friendRequestLimit(19, 'free', midnight, { sentToday: 0, quota: 3 }).left,
    ).toBe(1);
    expect(
      friendRequestLimit(5, 'free', midnight, { sentToday: 4, quota: 3 }).left,
    ).toBe(0);
    // no quota (Plus): the plan's limit as before
    expect(
      friendRequestLimit(5, 'plus', midnight, { sentToday: 5, quota: null }),
    ).toMatchObject({ left: 45, perDay: 50 });
  });
});
