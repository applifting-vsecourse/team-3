import { closePeople } from './close-people';

const isClose = closePeople({
  friendships: [
    { requesterId: 'a', addresseeId: 'b', pairKey: 'a:b', status: 'accepted' },
    { requesterId: 'a', addresseeId: 'c', pairKey: 'a:c', status: 'pending' },
  ],
  groupMembers: [
    { groupId: 'g', userId: 'admin', role: 'admin', status: 'active' },
    { groupId: 'g', userId: 'asks', role: 'member', status: 'pending' },
    { groupId: 'g', userId: 'blocked', role: 'member', status: 'blocked' },
  ],
  events: [{ id: 'e', organizerUserId: 'organizer', groupId: 'g' }] as never,
  participations: [{ eventId: 'e', userId: 'goes', status: 'withdrawn' }],
});

describe('closePeople', () => {
  it('friends see each other, a waiting request is not enough', () => {
    expect(isClose('a', 'b')).toBe(true);
    expect(isClose('b', 'a')).toBe(true);
    expect(isClose('c', 'a')).toBe(false);
  });

  it('the organizer and the group admins see who applied, not the other way', () => {
    expect(isClose('organizer', 'goes')).toBe(true);
    expect(isClose('admin', 'goes')).toBe(true);
    expect(isClose('goes', 'organizer')).toBe(false);
  });

  it('a group admin sees members and applicants, not the blocked', () => {
    expect(isClose('admin', 'asks')).toBe(true);
    expect(isClose('admin', 'blocked')).toBe(false);
  });
});
