import {
  ActionCandidate,
  isActionable,
  isWaiting,
  OpenActions,
  pairKey,
} from './waiting';

const none: OpenActions = {
  eventRequests: new Set(),
  groupRequests: new Set(),
  friendRequestsFrom: new Set(),
  waitlistedEvents: new Set(),
};

describe('upozornění that wait for their recipient (N13, #596)', () => {
  it.each([
    'request_received',
    'group_join_request',
    'friend_request',
    'friend_invite_joined_request',
    'place_freed',
  ] as const)('%s is actionable', (type) => {
    expect(isActionable(type)).toBe(true);
  });

  it.each([
    'request_approved',
    'event_changed',
    'friend_accepted',
    'friend_invite_joined',
    'participant_joined',
    'organizer_reminder',
  ] as const)('%s is news', (type) => {
    expect(isActionable(type)).toBe(false);
  });

  describe('a request to my event', () => {
    const candidate: ActionCandidate = {
      type: 'request_received',
      targetId: 'e1',
      actorId: 'jana',
    };

    it('waits while that person’s request is pending', () => {
      expect(
        isWaiting(candidate, {
          ...none,
          eventRequests: new Set([pairKey('e1', 'jana')]),
        }),
      ).toBe(true);
    });

    it('no longer once decided, withdrawn or started (no open request)', () => {
      expect(isWaiting(candidate, none)).toBe(false);
    });

    it('someone else’s pending request on the same event is not this one', () => {
      expect(
        isWaiting(candidate, {
          ...none,
          eventRequests: new Set([pairKey('e1', 'petr')]),
        }),
      ).toBe(false);
    });

    it('without the asker (an old row) it can’t be told, so it doesn’t wait', () => {
      expect(
        isWaiting(
          { ...candidate, actorId: null },
          { ...none, eventRequests: new Set([pairKey('e1', 'jana')]) },
        ),
      ).toBe(false);
    });
  });

  it('a request to my group waits while it is pending', () => {
    const candidate: ActionCandidate = {
      type: 'group_join_request',
      targetId: 'g1',
      actorId: 'jana',
    };
    const open = { ...none, groupRequests: new Set([pairKey('g1', 'jana')]) };

    expect(isWaiting(candidate, open)).toBe(true);
    expect(isWaiting(candidate, none)).toBe(false);
  });

  it.each(['friend_request', 'friend_invite_joined_request'] as const)(
    '%s waits while that person’s friendship request is pending',
    (type) => {
      const candidate: ActionCandidate = {
        type,
        targetId: 'petr',
        actorId: null,
      };

      expect(
        isWaiting(candidate, {
          ...none,
          friendRequestsFrom: new Set(['petr']),
        }),
      ).toBe(true);
      expect(isWaiting(candidate, none)).toBe(false);
    },
  );

  it('a freed place waits while I am still waiting on that event', () => {
    const candidate: ActionCandidate = {
      type: 'place_freed',
      targetId: 'e2',
      actorId: null,
    };

    expect(
      isWaiting(candidate, { ...none, waitlistedEvents: new Set(['e2']) }),
    ).toBe(true);
    expect(isWaiting(candidate, none)).toBe(false);
  });
});
