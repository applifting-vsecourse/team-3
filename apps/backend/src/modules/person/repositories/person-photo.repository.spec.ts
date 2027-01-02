import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { PersonPhotoRepository } from './person-photo.repository';

describe('PersonPhotoRepository', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new PersonPhotoRepository(prisma);

  beforeEach(() => jest.clearAllMocks());

  it('leaves out who has no photo and who the superadmin blocked', async () => {
    prisma.user.findMany.mockResolvedValue([] as never);

    await repository.withPhoto(['u-eva']);

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: { in: ['u-eva'] },
          photoImageKey: { not: null },
          blockedAt: null,
        },
      }),
    );
  });

  it('asks nothing about nobody', async () => {
    await expect(repository.withPhoto([])).resolves.toEqual([]);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('a friend is a friend from either side', async () => {
    prisma.friendship.findMany.mockResolvedValue([
      { requesterId: 'me', addresseeId: 'asked' },
      { requesterId: 'asking', addresseeId: 'me' },
    ] as never);

    await expect(
      repository.friendsAmong('me', ['asked', 'asking', 'stranger']),
    ).resolves.toEqual(new Set(['asked', 'asking']));
  });

  it('an applicant counts only at an event the viewer organizes, while the request stands', async () => {
    prisma.participation.findMany.mockResolvedValue([
      { userId: 'applicant' },
    ] as never);

    await expect(
      repository.applicantsAmong('me', ['applicant', 'stranger']),
    ).resolves.toEqual(new Set(['applicant']));
    expect(prisma.participation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: { in: ['applicant', 'stranger'] },
          status: { in: ['pending', 'approved'] },
          event: { organizerUserId: 'me' },
        },
      }),
    );
  });
});
