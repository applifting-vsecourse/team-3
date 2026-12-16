import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import type { GroupInviteByCode } from '@/modules/group/domain/invite';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import { GroupInviteRepository } from './group-invite.repository';

const CODE = 'q3Zr1hXkE0bLw9yT2vNcAa';
const now = new Date('2026-12-05T12:00:00.000Z');
const expiresAt = new Date('2026-12-12T12:00:00.000Z');

const setup = (): {
  prisma: DeepMockProxy<PrismaService>;
  repository: GroupInviteRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  // the transaction runs its callback on the same mock
  prisma.$transaction.mockImplementation(((
    callback: (tx: unknown) => unknown,
  ) => Promise.resolve(callback(prisma))) as never);
  return { prisma, repository: new GroupInviteRepository(prisma) };
};

const taken = (): Prisma.PrismaClientKnownRequestError =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });

const invite = (patch: Partial<GroupInviteByCode> = {}): GroupInviteByCode => ({
  kind: 'link',
  id: 'l1',
  groupId: 'g1',
  groupStatus: 'active',
  expiresAt,
  usedAt: null,
  createdById: 'admin',
  ...patch,
});

describe('GroupInviteRepository (#352, #742)', () => {
  it('finds where the account on an address stands in the group, the address compared without case (QA-A096)', async () => {
    const { prisma, repository } = setup();
    prisma.groupMember.findFirst.mockResolvedValueOnce({
      status: 'blocked',
    } as never);

    await expect(repository.membershipOfEmail('g1', 'petr@b.cz')).resolves.toBe(
      'blocked',
    );
    expect(prisma.groupMember.findFirst).toHaveBeenCalledWith({
      where: {
        groupId: 'g1',
        user: { email: { equals: 'petr@b.cz', mode: 'insensitive' } },
      },
      select: { status: true },
    });

    prisma.groupMember.findFirst.mockResolvedValueOnce(null);
    await expect(
      repository.membershipOfEmail('g1', 'nikdo@b.cz'),
    ).resolves.toBeNull();
  });

  it('a new invite stands beside the others; only the expired ones go', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.create.mockResolvedValue({
      id: 'l2',
      code: CODE,
      expiresAt,
    } as never);

    await expect(
      repository.create('g1', 'email', CODE, expiresAt, 'admin', now),
    ).resolves.toEqual({ id: 'l2', code: CODE, expiresAt });
    // used ones stay until they expire: the daily e-mail limit counts them
    expect(prisma.groupInvite.deleteMany).toHaveBeenCalledWith({
      where: { groupId: 'g1', expiresAt: { lte: now } },
    });
    expect(prisma.groupInvite.create).toHaveBeenCalledWith({
      data: {
        groupId: 'g1',
        kind: 'email',
        code: CODE,
        expiresAt,
        createdById: 'admin',
        createdAt: now,
      },
      select: { id: true, code: true, expiresAt: true },
    });
  });

  it('a code taken already: null, the caller draws again', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.create.mockRejectedValue(taken());

    await expect(
      repository.create('g1', 'link', CODE, expiresAt, 'admin', now),
    ).resolves.toBeNull();
  });

  it('counts the unused links that still work, only of active admins', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.count.mockResolvedValue(4);

    await expect(repository.countUnusedLinks('g1', now)).resolves.toBe(4);
    expect(prisma.groupInvite.count).toHaveBeenCalledWith({
      where: {
        groupId: 'g1',
        kind: 'link',
        usedAt: null,
        expiresAt: { gt: now },
        createdBy: {
          groupMemberships: {
            some: { groupId: 'g1', role: 'admin', status: 'active' },
          },
        },
      },
    });
  });

  it('reads a code with its group’s status; no address is in it', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.findUnique.mockResolvedValue({
      id: 'l1',
      kind: 'email',
      groupId: 'g1',
      expiresAt,
      usedAt: null,
      createdById: 'admin',
      group: { status: 'active' },
    } as never);

    await expect(repository.findByCode(CODE)).resolves.toEqual(
      invite({ kind: 'email' }),
    );
  });

  it('an invite whose e-mail failed goes, unless someone used it', async () => {
    const { prisma, repository } = setup();

    await repository.delete('g1', 'l1');

    expect(prisma.groupInvite.deleteMany).toHaveBeenCalledWith({
      where: { id: 'l1', groupId: 'g1', usedAt: null },
    });
  });

  it('counts the invites by e-mail since a moment, per group and per sender (QA-A024)', async () => {
    const { prisma, repository } = setup();
    const since = new Date('2026-12-04T12:00:00.000Z');

    await repository.countEmailInvitesSince('g1', since);
    await repository.countSenderEmailInvitesSince('admin', since);

    expect(prisma.groupInvite.count).toHaveBeenCalledWith({
      where: { groupId: 'g1', kind: 'email', createdAt: { gte: since } },
    });
    expect(prisma.groupInvite.count).toHaveBeenCalledWith({
      where: { createdById: 'admin', kind: 'email', createdAt: { gte: since } },
    });
  });

  describe('join', () => {
    it('uses the invite up and writes the member, marked as through the link', async () => {
      const { prisma, repository } = setup();
      prisma.groupInvite.updateMany.mockResolvedValue({ count: 1 });
      prisma.groupMember.createMany.mockResolvedValue({ count: 1 });

      await expect(
        repository.join(invite(), 'u1', 'create', now),
      ).resolves.toBe('joined');
      expect(prisma.groupInvite.updateMany).toHaveBeenCalledWith({
        where: { id: 'l1', usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      expect(prisma.groupMember.createMany).toHaveBeenCalledWith({
        data: expect.objectContaining({
          groupId: 'g1',
          userId: 'u1',
          status: 'active',
          joinedVia: 'link',
        }),
        skipDuplicates: true,
      });
    });

    it('someone else used it meanwhile: nothing written', async () => {
      const { prisma, repository } = setup();
      prisma.groupInvite.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        repository.join(invite(), 'u1', 'create', now),
      ).resolves.toBe('used-up');
      expect(prisma.groupMember.createMany).not.toHaveBeenCalled();
    });

    it('an invite by e-mail approves the waiting request', async () => {
      const { prisma, repository } = setup();
      prisma.groupInvite.updateMany.mockResolvedValue({ count: 1 });
      prisma.groupMember.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        repository.join(invite({ kind: 'email' }), 'u1', 'approve', now),
      ).resolves.toBe('joined');
      expect(prisma.groupMember.updateMany).toHaveBeenCalledWith({
        where: { groupId: 'g1', userId: 'u1', status: 'pending' },
        data: { status: 'active', joinedVia: 'email' },
      });
    });

    it('the membership changed meanwhile: rolled back, the caller decides again', async () => {
      const { prisma, repository } = setup();
      prisma.groupInvite.updateMany.mockResolvedValue({ count: 1 });
      prisma.groupMember.createMany.mockResolvedValue({ count: 0 });

      await expect(
        repository.join(invite(), 'u1', 'create', now),
      ).resolves.toBe('changed');
    });
  });
});
