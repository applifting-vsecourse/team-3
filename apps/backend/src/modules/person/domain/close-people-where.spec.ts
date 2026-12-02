import {
  applicantsToManagedEventsWhere,
  friendsAmongWhere,
  membersOfAdministeredGroupsWhere,
} from './close-people-where';

const ADMIN_OF_VIEWER = {
  members: { some: { userId: 'me', role: 'admin', status: 'active' } },
};

describe('who is close to the viewer (#346)', () => {
  it('friends: an accepted friendship, whoever asked', () => {
    expect(friendsAmongWhere('me', ['a', 'b'])).toEqual({
      status: 'accepted',
      OR: [
        { requesterId: 'me', addresseeId: { in: ['a', 'b'] } },
        { addresseeId: 'me', requesterId: { in: ['a', 'b'] } },
      ],
    });
  });

  it('organizer: any application to an event I organize or manage as an admin of its group, also a withdrawn one and a past event', () => {
    expect(applicantsToManagedEventsWhere('me', ['a'])).toEqual({
      userId: { in: ['a'] },
      // no condition on the state or the date
      event: {
        OR: [{ organizerUserId: 'me' }, { group: ADMIN_OF_VIEWER }],
      },
    });
  });

  it('group admin: a member or who asks to become one, not a blocked one', () => {
    expect(membersOfAdministeredGroupsWhere('me', ['a'])).toEqual({
      userId: { in: ['a'] },
      status: { in: ['pending', 'active'] },
      group: ADMIN_OF_VIEWER,
    });
  });
});
