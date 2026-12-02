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
