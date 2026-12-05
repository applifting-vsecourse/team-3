import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import { GroupInviteRepository } from './group-invite.repository';

const CODE = 'q3Zr1hXkE0bLw9yT2vNcAa';
const expiresAt = new Date('2026-12-19T12:00:00.000Z');

const setup = (): {
  prisma: DeepMockProxy<PrismaService>;
  repository: GroupInviteRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  return { prisma, repository: new GroupInviteRepository(prisma) };
};

describe('GroupInviteRepository (#352)', () => {
  it('a new link replaces the old code of the group', async () => {
    const { prisma, repository } = setup();

    await expect(repository.replace('g1', CODE, expiresAt)).resolves.toBe(true);
    expect(prisma.groupInvite.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { groupId: 'g1' },
        create: { groupId: 'g1', code: CODE, expiresAt },
        update: expect.objectContaining({ code: CODE, expiresAt }),
      }),
    );
  });

  it('a taken code is false, so the service draws again', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.upsert.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(repository.replace('g1', CODE, expiresAt)).resolves.toBe(
      false,
    );
  });

  it('reads a code with its group’s status', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.findUnique.mockResolvedValue({
      groupId: 'g1',
      expiresAt,
      group: { status: 'inactive' },
    } as never);

    await expect(repository.findByCode(CODE)).resolves.toEqual({
      groupId: 'g1',
      expiresAt,
      groupStatus: 'inactive',
    });
  });

  it('counts the group’s e-mails since a moment, storing no address', async () => {
    const { prisma, repository } = setup();
    const since = new Date('2026-12-04T12:00:00.000Z');

    await repository.countEmailsSince('g1', since);
    await repository.logEmail('g1', expiresAt);

    expect(prisma.groupInviteEmail.count).toHaveBeenCalledWith({
      where: { groupId: 'g1', createdAt: { gte: since } },
    });
    expect(prisma.groupInviteEmail.create).toHaveBeenCalledWith({
      data: { groupId: 'g1', createdAt: expiresAt },
    });
  });
});
