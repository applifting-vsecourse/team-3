import { JoinState } from '@/modules/event/domain/participation';
import {
  ASSIGN_UNTIL_BEFORE_START_MS,
  assignsFreedPlaces,
  decideWaitlist,
  freesPlace,
  isFull,
  nextInLine,
  raisesMaximum,
  Waiter,
} from '@/modules/event/domain/waitlist';

const now = new Date('2026-11-29T10:00:00.000Z');

const full = (overrides: Partial<JoinState> = {}): JoinState => ({
  eventStatus: 'published',
  startsAt: new Date('2026-12-01T17:00:00.000Z'),
  approvalMode: 'open',
  maxParticipants: 6,
  isOrganizer: false,
  isOutsideGroup: false,
  existingStatus: null,
  approvedCount: 6,
  offAppCount: 0,
  ...overrides,
});

describe('decideWaitlist (PO-08, #547)', () => {
  it('a full event: anyone who could otherwise join may wait', () => {
    expect(decideWaitlist(full(), now)).toEqual({ ok: true });
  });

  it('a full event with approval too: the request comes once a place is free', () => {
    expect(decideWaitlist(full({ approvalMode: 'approval' }), now)).toEqual({
      ok: true,
    });
  });

  it('someone who withdrew may wait again', () => {
    expect(decideWaitlist(full({ existingStatus: 'withdrawn' }), now)).toEqual({
      ok: true,
    });
  });

  it('a free place is joined, not waited for', () => {
    expect(decideWaitlist(full({ approvedCount: 5 }), now)).toEqual({
      ok: false,
      refusal: 'NOT_FULL',
    });
    expect(decideWaitlist(full({ maxParticipants: null }), now)).toEqual({
      ok: false,
      refusal: 'NOT_FULL',
    });
  });

  it('full only because of the people off the app (#556): waiting, not joining', () => {
    const offAppFull = full({ approvedCount: 4, offAppCount: 2 });
    expect(decideWaitlist(offAppFull, now)).toEqual({ ok: true });
    expect(
      decideWaitlist(full({ approvedCount: 4, offAppCount: 1 }), now),
    ).toEqual({ ok: false, refusal: 'NOT_FULL' });
  });

  it('the organizer raises the maximum instead', () => {
    expect(decideWaitlist(full({ isOrganizer: true }), now)).toEqual({
      ok: false,
      refusal: 'ORGANIZER_WAITLIST',
    });
  });

  it('a group admin manages it too: refused the same way (review #550)', () => {
    expect(decideWaitlist(full(), now, true)).toEqual({
      ok: false,
      refusal: 'ORGANIZER_WAITLIST',
    });
  });

  it.each([
    [{ existingStatus: 'approved' as const }, 'ALREADY_JOINED'],
    [{ existingStatus: 'pending' as const }, 'ALREADY_JOINED'],
    [{ existingStatus: 'rejected' as const }, 'PARTICIPATION_REFUSED'],
    [{ existingStatus: 'removed' as const }, 'PARTICIPATION_REFUSED'],
    [{ eventStatus: 'cancelled' as const }, 'EVENT_CANCELLED'],
    [{ eventStatus: 'hidden' as const }, 'EVENT_UNAVAILABLE'],
    [{ startsAt: now }, 'EVENT_STARTED'],
    [{ isOutsideGroup: true }, 'MEMBERS_ONLY'],
  ])('who could not join anyway can not wait either: %j', (state, refusal) => {
    expect(decideWaitlist(full(state), now)).toEqual({ ok: false, refusal });
  });
});

describe('raisesMaximum (PO-08)', () => {
  it.each([
    [6, 8, true],
    [6, null, true],
    [6, 6, false],
    [6, 4, false],
    [6, undefined, false],
    // no maximum before: never full, nobody waits
    [null, 8, false],
    [null, null, false],
  ])('%p → %p: %p', (before, after, expected) => {
    expect(raisesMaximum(before, after)).toBe(expected);
  });
});

describe('isFull (review #550, #556)', () => {
  it.each([
    [{ approvedCount: 6, offAppCount: 0 }, 6, true],
    [{ approvedCount: 5, offAppCount: 0 }, 6, false],
    // the people off the app take places like the approved
    [{ approvedCount: 4, offAppCount: 2 }, 6, true],
    [{ approvedCount: 0, offAppCount: 6 }, 6, true],
    [{ approvedCount: 4, offAppCount: 1 }, 6, false],
    [{ approvedCount: 40, offAppCount: 5 }, null, false],
  ])('%j of %p: %p', (headcount, max, expected) => {
    expect(isFull(headcount, max)).toBe(expected);
  });
});

describe('freesPlace (PO-08, #556)', () => {
  const before = { maxParticipants: 6, offAppCount: 2 };

  it.each([
    [{ maxParticipants: 8 }, true],
    [{ maxParticipants: null }, true],
    [{ maxParticipants: 6 }, false],
    [{ maxParticipants: 4 }, false],
    // fewer people off the app: their place is free, like after a sign-off
    [{ offAppCount: 1 }, true],
    [{ offAppCount: 0 }, true],
    [{ offAppCount: 2 }, false],
    [{ offAppCount: 3 }, false],
    [{}, false],
  ])('%j: %p', (changes, expected) => {
    expect(freesPlace(before, changes)).toBe(expected);
  });

  it('no maximum: never full, fewer people off the app free nothing', () => {
    expect(
      freesPlace({ maxParticipants: null, offAppCount: 2 }, { offAppCount: 0 }),
    ).toBe(false);
  });
});

describe('who gets a freed place (#79)', () => {
  const inADay = new Date(now.getTime() + ASSIGN_UNTIL_BEFORE_START_MS);
  const waiter = (userId: string, overrides: Partial<Waiter> = {}): Waiter => ({
    userId,
    existingStatus: null,
    isOutsideGroup: false,
    ...overrides,
  });
  const onePlace = full({ approvedCount: 5 });

  it('the one waiting longest, who comes first in the list', () => {
    expect(
      nextInLine(onePlace, [waiter('first'), waiter('second')], now)?.userId,
    ).toBe('first');
  });

  it.each([
    ['outside the group', { isOutsideGroup: true }],
    ['removed by the organizer', { existingStatus: 'removed' }],
    ['rejected', { existingStatus: 'rejected' }],
    ['going already', { existingStatus: 'approved' }],
  ] as const)('skips who can’t join: %s', (_why, overrides) => {
    expect(
      nextInLine(onePlace, [waiter('first', overrides), waiter('second')], now)
        ?.userId,
    ).toBe('second');
  });

  it('who signed off and waits again is in the line as anyone else', () => {
    expect(
      nextInLine(
        onePlace,
        [waiter('back', { existingStatus: 'withdrawn' })],
        now,
      )?.userId,
    ).toBe('back');
  });

  it('nobody while the event is full, the people off the app included', () => {
    const waiters = [waiter('first')];
    expect(nextInLine(full(), waiters, now)).toBeNull();
    expect(
      nextInLine(full({ approvedCount: 4, offAppCount: 2 }), waiters, now),
    ).toBeNull();
    expect(
      nextInLine(full({ maxParticipants: null }), waiters, now)?.userId,
    ).toBe('first');
  });

  it.each(['cancelled', 'hidden', 'deleted'] as const)(
    'nobody on a %s event',
    (eventStatus) => {
      expect(
        nextInLine({ ...onePlace, eventStatus }, [waiter('first')], now),
      ).toBeNull();
    },
  );

  it('until exactly a day before the start, later nobody', () => {
    const later = new Date(inADay.getTime() - 1);
    expect(
      assignsFreedPlaces({ approvalMode: 'open', startsAt: inADay }, now),
    ).toBe(true);
    expect(
      assignsFreedPlaces({ approvalMode: 'open', startsAt: later }, now),
    ).toBe(false);
    expect(
      nextInLine({ ...onePlace, startsAt: later }, [waiter('first')], now),
    ).toBeNull();
  });

  it('with approval the organizer decides, nobody gets it by themselves', () => {
    expect(
      nextInLine({ ...onePlace, approvalMode: 'approval' }, [waiter('a')], now),
    ).toBeNull();
  });
});
