import { notBlockedInGroupWhere } from './blocked-group-where';

type EventRow = {
  groupId: string | null;
  organizerUserId: string;
  blockedUserIds: string[];
};

/** The where above, read for one event – the fields it uses, nothing more. */
const matches = (event: EventRow, viewerId: string): boolean => {
  const where = notBlockedInGroupWhere(viewerId) as {
    OR: [
      { groupId: null },
      { organizerUserId: string },
      {
        group: {
          members: { none: { userId: string; status: 'blocked' } };
        };
      },
    ];
  };
  const [noGroup, own, notBlocked] = where.OR;
  return (
    event.groupId === noGroup.groupId ||
    event.organizerUserId === own.organizerUserId ||
    (event.groupId !== null &&
      !event.blockedUserIds.includes(notBlocked.group.members.none.userId))
  );
};

describe('notBlockedInGroupWhere (#63)', () => {
  it.each([
    [
      'an event of a group that blocked the viewer is left out',
      {
        groupId: 'g1',
        organizerUserId: 'u-petra',
        blockedUserIds: ['u-jakub'],
      },
      false,
    ],
    [
      'an event of a group that blocked someone else stays',
      { groupId: 'g1', organizerUserId: 'u-petra', blockedUserIds: ['u-eva'] },
      true,
    ],
    [
      'an event without a group stays',
      { groupId: null, organizerUserId: 'u-petra', blockedUserIds: [] },
      true,
    ],
    [
      'the viewer’s own event stays',
      {
        groupId: 'g1',
        organizerUserId: 'u-jakub',
        blockedUserIds: ['u-jakub'],
      },
      true,
    ],
  ])('%s', (_, event, expected) => {
    expect(matches(event, 'u-jakub')).toBe(expected);
  });

  it('is exactly the three ways in', () => {
    expect(notBlockedInGroupWhere('u-jakub')).toEqual({
      OR: [
        { groupId: null },
        { organizerUserId: 'u-jakub' },
        {
          group: {
            members: { none: { userId: 'u-jakub', status: 'blocked' } },
          },
        },
      ],
    });
  });
});
