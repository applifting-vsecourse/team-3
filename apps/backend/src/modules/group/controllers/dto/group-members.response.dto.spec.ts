import { GroupMembersResponseDto } from './group-members.response.dto';

describe('GroupMembersResponseDto.fromDomain', () => {
  it('sends a request with its message, and nothing beyond the entry (#175)', () => {
    const since = new Date('2026-10-24T10:00:00.000Z');
    const withMore = {
      userId: 'u-jakub',
      name: 'Jakub Král',
      nickname: 'Kuba',
      role: 'member' as const,
      since,
      message: 'Ahoj',
      joinedVia: null,
      email: 'jakub@example.com',
    };

    expect(
      GroupMembersResponseDto.fromDomain(
        {
          requests: [withMore],
          members: [],
          blocked: [{ ...withMore, userId: 'u-karel', message: null }],
        },
        new Set(['u-jakub']),
        new Map([['u-jakub', 'photo-jakub']]),
      ),
    ).toEqual({
      requests: [
        {
          userId: 'u-jakub',
          nickname: 'Kuba',
          fullName: 'Jakub Král',
          photoKey: 'photo-jakub',
          role: 'member',
          since,
          message: 'Ahoj',
          joinedVia: null,
        },
      ],
      members: [],
      // #63 with #346: a blocked user's full name only to whom they are close
      blocked: [
        {
          userId: 'u-karel',
          nickname: 'Kuba',
          fullName: null,
          photoKey: null,
          role: 'member',
          since,
          message: null,
          joinedVia: null,
        },
      ],
    });
  });

  it('says which invite a member came through (#352)', () => {
    const since = new Date('2026-12-05T10:00:00.000Z');
    const member = {
      userId: 'u-eva',
      name: 'Eva Malá',
      nickname: 'Eva',
      role: 'member' as const,
      since,
      message: null,
      joinedVia: 'email' as const,
    };
    expect(
      GroupMembersResponseDto.fromDomain(
        { requests: [], members: [member], blocked: [] },
        new Set(['u-eva']),
        new Map(),
      ).members[0]!.joinedVia,
    ).toBe('email');
  });
});
