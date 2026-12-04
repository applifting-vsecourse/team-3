import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { PersonRepository } from './person.repository';

describe('PersonRepository.closeAmong (#346)', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new PersonRepository(prisma);

  it('joins friends (from either side), applicants to my events and members of my groups', async () => {
    prisma.friendship.findMany.mockResolvedValue([
      { requesterId: 'me', addresseeId: 'friend-asked' },
      { requesterId: 'friend-asking', addresseeId: 'me' },
    ] as never);
    prisma.participation.findMany.mockResolvedValue([
      { userId: 'applicant' },
    ] as never);
    prisma.groupMember.findMany.mockResolvedValue([
      { userId: 'member' },
      { userId: 'applicant' },
    ] as never);

    await expect(
      repository.closeAmong('me', [
        'friend-asked',
        'friend-asking',
        'applicant',
        'member',
        'stranger',
      ]),
    ).resolves.toEqual(
      new Set(['friend-asked', 'friend-asking', 'applicant', 'member']),
    );
  });
});

describe('PersonRepository.closeViewers (#346, review #601)', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new PersonRepository(prisma);

  it('collects the viewers who are friends, organize or admin the event, or admin the group — only those asked about', async () => {
    prisma.friendship.findMany.mockResolvedValue([
      { requesterId: 'p', addresseeId: 'friend' },
    ] as never);
    prisma.participation.findMany.mockResolvedValue([
      { event: { organizerUserId: 'organizer', group: null } },
      // a group's event: its admin among the viewers, its founder not asked about
      {
        event: {
          organizerUserId: 'someone-else',
          group: { members: [{ userId: 'event-admin' }] },
        },
      },
    ] as never);
    prisma.groupMember.findMany.mockResolvedValue([
      { group: { members: [{ userId: 'group-admin' }] } },
    ] as never);

    await expect(
      repository.closeViewers('p', [
        'friend',
        'organizer',
        'event-admin',
        'group-admin',
        'stranger',
      ]),
    ).resolves.toEqual(
      new Set(['friend', 'organizer', 'event-admin', 'group-admin']),
    );
    expect(prisma.friendship.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.participation.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.groupMember.findMany).toHaveBeenCalledTimes(1);
  });
});
