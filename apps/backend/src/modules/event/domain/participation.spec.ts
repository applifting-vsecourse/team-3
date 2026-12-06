import {
  decideJoin,
  decideLeave,
  decideRemove,
  decideRequests,
  JoinState,
  NO_NEW_REQUEST_STATUSES,
  RequestsState,
} from './participation';

const now = new Date('2026-10-24T08:00:00.000Z');
const tomorrow = new Date('2026-10-25T16:00:00.000Z');

const state = (overrides: Partial<JoinState> = {}): JoinState => ({
  eventStatus: 'published',
  startsAt: tomorrow,
  approvalMode: 'open',
  maxParticipants: 6,
  isOrganizer: false,
  isOutsideGroup: false,
  existingStatus: null,
  approvedCount: 2,
  offAppCount: 0,
  ...overrides,
});

describe('decideJoin', () => {
  it('a members-only event outside the group, found under the lock, refuses MEMBERS_ONLY (#266)', () => {
    expect(decideJoin(state({ isOutsideGroup: true }), now)).toEqual({
      ok: false,
      refusal: 'MEMBERS_ONLY',
    });
  });

  it('an event without approval: joined at once', () => {
    expect(decideJoin(state(), now)).toEqual({ ok: true, status: 'approved' });
  });

  it('the last place can be taken; a full event refuses EVENT_FULL', () => {
    expect(decideJoin(state({ approvedCount: 5 }), now)).toMatchObject({
      ok: true,
    });
    expect(decideJoin(state({ approvedCount: 6 }), now)).toEqual({
      ok: false,
      refusal: 'EVENT_FULL',
    });
  });

  it('the people off the app (#556) take places: 3 approved + 2 off the app of 6 leave one', () => {
    expect(
      decideJoin(state({ approvedCount: 3, offAppCount: 2 }), now),
    ).toMatchObject({ ok: true });
    expect(
      decideJoin(state({ approvedCount: 4, offAppCount: 2 }), now),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
    // nobody in the app, the organizer's people fill it alone
    expect(
      decideJoin(state({ approvedCount: 0, offAppCount: 6 }), now),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
    // a request to such an event is refused too (B-031)
    expect(
      decideJoin(
        state({ approvalMode: 'approval', approvedCount: 0, offAppCount: 6 }),
        now,
      ),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
  });

  it('without a maximum the people off the app never fill it (#556)', () => {
    expect(
      decideJoin(
        state({ maxParticipants: null, approvedCount: 10, offAppCount: 90 }),
        now,
      ),
    ).toMatchObject({ ok: true });
  });

  it('not twice: an approved or pending participation refuses ALREADY_JOINED', () => {
    for (const existingStatus of ['approved', 'pending'] as const) {
      expect(decideJoin(state({ existingStatus }), now)).toEqual({
        ok: false,
        refusal: 'ALREADY_JOINED',
      });
    }
  });

  it('who withdrew may come back; who was rejected or removed may not', () => {
    expect(decideJoin(state({ existingStatus: 'withdrawn' }), now)).toEqual({
      ok: true,
      status: 'approved',
    });
    for (const existingStatus of ['rejected', 'removed'] as const) {
      expect(decideJoin(state({ existingStatus }), now)).toEqual({
        ok: false,
        refusal: 'PARTICIPATION_REFUSED',
      });
    }
  });

  it.each(['hidden', 'deleted'] as const)(
    'not on a %s event: the superadmin took it down while the join waited (#308)',
    (eventStatus) => {
      expect(decideJoin(state({ eventStatus }), now)).toEqual({
        ok: false,
        refusal: 'EVENT_UNAVAILABLE',
      });
    },
  );

  it('not on a cancelled event, nor one that started (or starts now)', () => {
    expect(decideJoin(state({ eventStatus: 'cancelled' }), now)).toEqual({
      ok: false,
      refusal: 'EVENT_CANCELLED',
    });
    expect(decideJoin(state({ startsAt: now }), now)).toEqual({
      ok: false,
      refusal: 'EVENT_STARTED',
    });
  });

  it('without a maximum the event never refuses EVENT_FULL (PO 26. 11.)', () => {
    expect(
      decideJoin(state({ maxParticipants: null, approvedCount: 500 }), now),
    ).toEqual({ ok: true, status: 'approved' });
  });

  it('with approval, a participant waits for the organizer (pending, #53)', () => {
    expect(decideJoin(state({ approvalMode: 'approval' }), now)).toEqual({
      ok: true,
      status: 'pending',
    });
    // a request takes no place, but a full event takes no request either
    // (B-031): the organizer couldn't approve it (#53)
    expect(
      decideJoin(state({ approvalMode: 'approval', approvedCount: 6 }), now),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
  });

  it('the organizer joins approved even with approval, and counts towards the capacity (Q12)', () => {
    expect(
      decideJoin(state({ approvalMode: 'approval', isOrganizer: true }), now),
    ).toEqual({ ok: true, status: 'approved' });
    expect(
      decideJoin(state({ isOrganizer: true, approvedCount: 6 }), now),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
  });

  it("an admin of the event's group joins approved too, no request to themselves (QA-A085)", () => {
    expect(
      decideJoin(state({ approvalMode: 'approval', isGroupAdmin: true }), now),
    ).toEqual({ ok: true, status: 'approved' });
    expect(
      decideJoin(state({ isGroupAdmin: true, approvedCount: 6 }), now),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
  });
});

describe('NO_NEW_REQUEST_STATUSES (#182)', () => {
  it('are exactly the statuses decideJoin refuses a new request for', () => {
    const statuses = [
      'pending',
      'approved',
      'rejected',
      'withdrawn',
      'removed',
    ] as const;
    const refused = statuses.filter(
      (existingStatus) => !decideJoin(state({ existingStatus }), now).ok,
    );
    expect([...NO_NEW_REQUEST_STATUSES].sort()).toEqual([...refused].sort());
  });
});

describe('decideLeave', () => {
  it('a participant or a waiting request can leave before the start', () => {
    for (const existingStatus of ['approved', 'pending'] as const) {
      expect(decideLeave({ startsAt: tomorrow, existingStatus }, now)).toEqual({
        ok: true,
      });
    }
  });

  it('not after the start', () => {
    expect(
      decideLeave({ startsAt: now, existingStatus: 'approved' }, now),
    ).toEqual({ ok: false, refusal: 'EVENT_STARTED' });
  });

  it('someone who is not in cannot leave', () => {
    for (const existingStatus of [null, 'withdrawn', 'rejected'] as const) {
      expect(decideLeave({ startsAt: tomorrow, existingStatus }, now)).toEqual({
        ok: false,
        refusal: 'NOT_JOINED',
      });
    }
  });
});

describe('decideRequests (#53)', () => {
  const requests = (overrides: Partial<RequestsState> = {}): RequestsState => ({
    eventStatus: 'published',
    startsAt: tomorrow,
    maxParticipants: 6,
    approvedCount: 4,
    offAppCount: 0,
    requestStatuses: ['pending'],
    ...overrides,
  });

  it('without a maximum any number of requests can be approved (PO 26. 11.)', () => {
    expect(
      decideRequests(
        requests({
          maxParticipants: null,
          approvedCount: 50,
          requestStatuses: ['pending', 'pending'],
        }),
        'approve',
        now,
      ),
    ).toEqual({ ok: true });
  });

  it('the organizer approves or rejects a waiting request', () => {
    expect(decideRequests(requests(), 'approve', now)).toEqual({ ok: true });
    expect(decideRequests(requests(), 'reject', now)).toEqual({ ok: true });
  });

  it('the last place can be approved; past it approving is EVENT_FULL, rejecting still works', () => {
    expect(
      decideRequests(requests({ approvedCount: 5 }), 'approve', now),
    ).toEqual({ ok: true });
    expect(
      decideRequests(requests({ approvedCount: 6 }), 'approve', now),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
    expect(
      decideRequests(requests({ approvedCount: 6 }), 'reject', now),
    ).toEqual({ ok: true });
  });

  it('the people off the app (#556) take places: approving counts them', () => {
    // 4 approved + 1 off the app of 6: one place
    expect(
      decideRequests(requests({ offAppCount: 1 }), 'approve', now),
    ).toEqual({ ok: true });
    expect(
      decideRequests(
        requests({ offAppCount: 1, requestStatuses: ['pending', 'pending'] }),
        'approve',
        now,
      ),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
    expect(
      decideRequests(requests({ offAppCount: 2 }), 'approve', now),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
    expect(decideRequests(requests({ offAppCount: 2 }), 'reject', now)).toEqual(
      { ok: true },
    );
  });

  it('all or none: two requests for one free place approve none', () => {
    expect(
      decideRequests(
        requests({ approvedCount: 5, requestStatuses: ['pending', 'pending'] }),
        'approve',
        now,
      ),
    ).toEqual({ ok: false, refusal: 'EVENT_FULL' });
  });

  it('only waiting requests: withdrawn, decided or missing is NOT_PENDING', () => {
    for (const status of [
      'withdrawn',
      'approved',
      'rejected',
      'removed',
      null,
    ] as const) {
      expect(
        decideRequests(
          requests({ requestStatuses: ['pending', status] }),
          'approve',
          now,
        ),
      ).toEqual({ ok: false, refusal: 'NOT_PENDING' });
    }
  });

  it('not on a cancelled event, nor one that started', () => {
    expect(
      decideRequests(requests({ eventStatus: 'cancelled' }), 'approve', now),
    ).toEqual({ ok: false, refusal: 'EVENT_CANCELLED' });
    expect(decideRequests(requests({ startsAt: now }), 'reject', now)).toEqual({
      ok: false,
      refusal: 'EVENT_STARTED',
    });
  });
});

describe('decideRemove (#60)', () => {
  const now = new Date('2026-10-23T08:00:00.000Z');
  const state = {
    eventStatus: 'published' as const,
    startsAt: new Date('2026-10-25T16:00:00.000Z'),
    existingStatus: 'approved' as const,
  };

  it('removes a participant of an event still to come', () => {
    expect(decideRemove(state, now)).toEqual({ ok: true });
  });

  it.each([
    [{ eventStatus: 'cancelled' as const }, 'EVENT_CANCELLED'],
    [{ eventStatus: 'hidden' as const }, 'EVENT_UNAVAILABLE'],
    [{ startsAt: now }, 'EVENT_STARTED'],
    [{ existingStatus: 'pending' as const }, 'NOT_APPROVED'],
    [{ existingStatus: 'withdrawn' as const }, 'NOT_APPROVED'],
    [{ existingStatus: null }, 'NOT_APPROVED'],
  ])('refuses %o with %s', (change, refusal) => {
    expect(decideRemove({ ...state, ...change }, now)).toEqual({
      ok: false,
      refusal,
    });
  });
});
