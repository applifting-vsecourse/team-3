import { JoinState } from '@/modules/event/domain/participation';
import { decideWaitlist, raisesMaximum } from '@/modules/event/domain/waitlist';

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
