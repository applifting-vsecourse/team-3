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
      email: 'jakub@example.com',
    };

    expect(
      GroupMembersResponseDto.fromDomain(
        { requests: [withMore], members: [] },
        new Set(['u-jakub']),
      ),
    ).toEqual({
      requests: [
        {
          userId: 'u-jakub',
          nickname: 'Kuba',
          fullName: 'Jakub Král',
          role: 'member',
          since,
          message: 'Ahoj',
        },
      ],
      members: [],
    });
  });
});
