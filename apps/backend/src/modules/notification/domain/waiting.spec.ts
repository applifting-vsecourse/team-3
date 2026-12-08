import {
  ACTIONABLE_TYPES,
  ActionCandidate,
  decisionFor,
  isWaiting,
  OpenActions,
  pairKey,
  stillWaiting,
} from './waiting';

const none: OpenActions = {
  eventRequests: new Set(),
  groupRequests: new Set(),
  friendRequestsFrom: new Set(),
  waitlistedEvents: new Set(),
};

describe('upozornění that wait for their recipient (N13, #596)', () => {
  it('only requests and a freed place wait; the rest is news (decided 6. 12.)', () => {
    expect(ACTIONABLE_TYPES).toEqual([
      'request_received',
      'group_join_request',
      'friend_request',
      'friend_invite_joined_request',
      'place_freed',
    ]);
  });

  describe('one per request (review)', () => {
    const open: OpenActions = {
      ...none,
      eventRequests: new Set([pairKey('e1', 'jana')]),
      friendRequestsFrom: new Set(['petr']),
    };
    const ask = (
      id: string,
      type: ActionCandidate['type'],
      targetId: string,
      actorId: string | null,
    ): ActionCandidate & { id: string } => ({ id, type, targetId, actorId });

    it('a request sent again after a withdrawal counts once, the newest kept', () => {
      expect(
        stillWaiting(
          [
            ask('n3', 'request_received', 'e1', 'jana'),
            ask('n1', 'request_received', 'e1', 'jana'),
          ],
          open,
        ).map((c) => c.id),
      ).toEqual(['n3']);
    });

    it('a friendship asked by invite and directly is one request', () => {
      expect(
        stillWaiting(
          [
            ask('n4', 'friend_request', 'petr', null),
            ask('n2', 'friend_invite_joined_request', 'petr', null),
          ],
          open,
        ).map((c) => c.id),
      ).toEqual(['n4']);
    });

    it('different people’s requests to one event are two', () => {
      const both = {
        ...open,
        eventRequests: new Set([pairKey('e1', 'jana'), pairKey('e1', 'eva')]),
      };
      expect(
        stillWaiting(
          [
            ask('n2', 'request_received', 'e1', 'eva'),
            ask('n1', 'request_received', 'e1', 'jana'),
          ],
          both,
        ).map((c) => c.id),
      ).toEqual(['n2', 'n1']);
    });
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

  describe('what the row’s buttons decide', () => {
    const ask = (
      type: ActionCandidate['type'],
      targetId: string,
      actorId: string | null,
    ): ActionCandidate => ({ type, targetId, actorId });

    it('a request to an event or a group: whose, to what', () => {
      expect(decisionFor(ask('request_received', 'e1', 'jana'))).toEqual({
        kind: 'event',
        targetId: 'e1',
        userId: 'jana',
      });
      expect(decisionFor(ask('group_join_request', 'g1', 'jana'))).toEqual({
        kind: 'group',
        targetId: 'g1',
        userId: 'jana',
      });
    });

    it('a friendship: the one who asked, also after joining by an invite', () => {
      for (const type of [
        'friend_request',
        'friend_invite_joined_request',
      ] as const) {
        expect(decisionFor(ask(type, 'petr', null))).toEqual({
          kind: 'friend',
          targetId: 'petr',
          userId: 'petr',
        });
      }
    });

    it('none for a freed place, nor without knowing who asked', () => {
      expect(decisionFor(ask('place_freed', 'e2', null))).toBeNull();
      expect(decisionFor(ask('request_received', 'e1', null))).toBeNull();
    });
  });
});
