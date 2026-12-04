import {
  applicantsToManagedEventsWhere,
  applicationsToEventsManagedByWhere,
  friendsAmongWhere,
  friendsOfPersonWhere,
  membershipsInGroupsAdministeredByWhere,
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

describe('to which viewers is the person close (#346, review #601)', () => {
  const ADMIN_AMONG = {
    members: {
      some: { userId: { in: ['v1', 'v2'] }, role: 'admin', status: 'active' },
    },
  };

  it('friends: an accepted friendship with any of the viewers', () => {
    expect(friendsOfPersonWhere('p', ['v1', 'v2'])).toEqual({
      status: 'accepted',
      OR: [
        { requesterId: 'p', addresseeId: { in: ['v1', 'v2'] } },
        { addresseeId: 'p', requesterId: { in: ['v1', 'v2'] } },
      ],
    });
  });

  it('applications: to an event any viewer organizes or manages as its group admin, in any state', () => {
    expect(applicationsToEventsManagedByWhere('p', ['v1', 'v2'])).toEqual({
      userId: 'p',
      event: {
        OR: [{ organizerUserId: { in: ['v1', 'v2'] } }, { group: ADMIN_AMONG }],
      },
    });
  });

  it('memberships: a member or applicant of a group any viewer is an admin of', () => {
    expect(membershipsInGroupsAdministeredByWhere('p', ['v1', 'v2'])).toEqual({
      userId: 'p',
      status: { in: ['pending', 'active'] },
      group: ADMIN_AMONG,
    });
  });
});
