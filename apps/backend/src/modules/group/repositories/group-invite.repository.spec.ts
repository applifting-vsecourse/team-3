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

const link: GroupInviteByCode = {
  kind: 'link',
  id: 'l1',
  groupId: 'g1',
  groupStatus: 'active',
  expiresAt,
  useCount: 2,
  maxUses: 10,
  createdById: 'admin',
};
const personal: GroupInviteByCode = {
  kind: 'email',
  id: 'i1',
  groupId: 'g1',
  groupStatus: 'active',
  expiresAt,
  email: 'eva@example.cz',
  usedAt: null,
  revokedAt: null,
};

describe('GroupInviteRepository (#352)', () => {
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

  it('a new link stands beside the others; only the dead ones go', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.create.mockResolvedValue({ id: 'l2' } as never);

    await expect(
      repository.createLink('g1', CODE, expiresAt, 5, 'admin', now),
    ).resolves.toEqual({ id: 'l2' });
    // the raw delete removes only expired or used-up links of this group
    const [sql] = prisma.$executeRaw.mock.calls[0]! as unknown as [
      TemplateStringsArray,
    ];
    expect(sql.join('?')).toContain(
      '"expiresAt" <= ? OR "useCount" >= "maxUses"',
    );
    expect(prisma.groupInvite.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          groupId: 'g1',
          code: CODE,
          expiresAt,
          maxUses: 5,
          createdById: 'admin',
          createdAt: now,
        },
      }),
    );
    expect(prisma.groupInvite.deleteMany).not.toHaveBeenCalled();
  });

  it('a taken code is null, so the service draws again', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.create.mockRejectedValue(taken());

    await expect(
      repository.createLink('g1', CODE, expiresAt, 5, 'admin', now),
    ).resolves.toBeNull();
  });

  it('lists only the links that still work, with who created them', async () => {
    const { prisma, repository } = setup();
    const creator = { id: 'admin', nickname: 'Jana N.' };
    prisma.groupInvite.findMany.mockResolvedValue([
      {
        id: 'l1',
        code: 'a',
        expiresAt,
        maxUses: 10,
        useCount: 3,
        createdBy: creator,
      },
      {
        id: 'l2',
        code: 'b',
        expiresAt,
        maxUses: 1,
        useCount: 1,
        createdBy: null,
      },
    ] as never);

    const links = await repository.findActiveLinks('g1', now);

    expect(links.map(({ id }) => id)).toEqual(['l1']);
    expect(links[0]!.createdBy).toEqual(creator);
    expect(prisma.groupInvite.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          groupId: 'g1',
          expiresAt: { gt: now },
          // only links of a creator who is still an active admin (review #631)
          createdBy: {
            groupMemberships: {
              some: { groupId: 'g1', role: 'admin', status: 'active' },
            },
          },
        },
      }),
    );
  });

  it('revokes one link of the group, not another group’s', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.deleteMany.mockResolvedValue({ count: 0 });

    await expect(repository.revokeLink('g1', 'l9')).resolves.toBe(false);
    expect(prisma.groupInvite.deleteMany).toHaveBeenCalledWith({
      where: { id: 'l9', groupId: 'g1' },
    });
  });

  it('reads a link’s code with its group’s status and count', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.findUnique.mockResolvedValue({
      id: 'l1',
      groupId: 'g1',
      expiresAt,
      maxUses: 10,
      useCount: 2,
      createdById: 'admin',
      group: { status: 'active' },
    } as never);

    await expect(repository.findByCode(CODE)).resolves.toEqual(link);
    expect(prisma.groupEmailInvite.findUnique).not.toHaveBeenCalled();
  });

  it('a code that is no link may be a personal invite', async () => {
    const { prisma, repository } = setup();
    prisma.groupInvite.findUnique.mockResolvedValue(null);
    prisma.groupEmailInvite.findUnique.mockResolvedValue({
      id: 'i1',
      groupId: 'g1',
      email: 'eva@example.cz',
      expiresAt,
      usedAt: null,
      revokedAt: null,
      group: { status: 'active' },
    } as never);

    await expect(repository.findByCode(CODE)).resolves.toEqual(personal);
  });

  it('creating a personal invite stops nothing yet: the earlier one waits for the send', async () => {
    const { prisma, repository } = setup();
    prisma.groupEmailInvite.create.mockResolvedValue({
      id: 'i2',
      expiresAt,
    } as never);

    await expect(
      repository.createEmailInvite(
        'g1',
        CODE,
        'eva@example.cz',
        expiresAt,
        now,
        'admin1',
      ),
    ).resolves.toEqual({ id: 'i2', email: 'eva@example.cz', expiresAt });
    expect(prisma.groupEmailInvite.updateMany).not.toHaveBeenCalled();
    // who sent it: the sender's daily limit (QA-A024)
    expect(prisma.groupEmailInvite.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ createdById: 'admin1' }),
      }),
    );
  });

  it("counts the sender's invites in all their groups (QA-A024)", async () => {
    const { prisma, repository } = setup();
    prisma.groupEmailInvite.count.mockResolvedValue(7);

    await expect(
      repository.countSenderEmailInvitesSince('admin1', now),
    ).resolves.toBe(7);
    expect(prisma.groupEmailInvite.count).toHaveBeenCalledWith({
      where: { createdById: 'admin1', createdAt: { gte: now } },
    });
  });

  it('after the send, the earlier invites to the address stop and lose it, the new one stays', async () => {
    const { prisma, repository } = setup();

    await repository.revokeEarlierEmailInvites(
      'g1',
      'eva@example.cz',
      'i2',
      now,
    );

    expect(prisma.groupEmailInvite.updateMany).toHaveBeenCalledWith({
      where: {
        groupId: 'g1',
        email: 'eva@example.cz',
        usedAt: null,
        revokedAt: null,
        id: { not: 'i2' },
      },
      data: { revokedAt: now, email: null },
    });
  });

  it('counts the group’s personal invites since a moment, revoked ones too', async () => {
    const { prisma, repository } = setup();
    const since = new Date('2026-12-04T12:00:00.000Z');

    await repository.countEmailInvitesSince('g1', since);

    expect(prisma.groupEmailInvite.count).toHaveBeenCalledWith({
      where: { groupId: 'g1', createdAt: { gte: since } },
    });
  });

  describe('join', () => {
    it('takes one of the link’s places and writes the member, marked as through the link', async () => {
      const { prisma, repository } = setup();
      prisma.$executeRaw.mockResolvedValue(1);
      prisma.groupMember.createMany.mockResolvedValue({ count: 1 });

      await expect(repository.join(link, 'u1', 'create', now)).resolves.toBe(
        'joined',
      );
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

    it('no place left: nothing written', async () => {
      const { prisma, repository } = setup();
      prisma.$executeRaw.mockResolvedValue(0);

      await expect(repository.join(link, 'u1', 'create', now)).resolves.toBe(
        'used-up',
      );
      expect(prisma.groupMember.createMany).not.toHaveBeenCalled();
    });

    it('uses up a personal invite and approves the waiting request', async () => {
      const { prisma, repository } = setup();
      prisma.groupEmailInvite.updateMany.mockResolvedValue({ count: 1 });
      prisma.groupMember.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        repository.join(personal, 'u1', 'approve', now),
      ).resolves.toBe('joined');
      expect(prisma.groupEmailInvite.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'i1',
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        // a used invite keeps no address (review #631)
        data: { usedAt: now, email: null },
      });
      expect(prisma.groupMember.updateMany).toHaveBeenCalledWith({
        where: { groupId: 'g1', userId: 'u1', status: 'pending' },
        data: { status: 'active', joinedVia: 'email' },
      });
    });

    it('the membership changed meanwhile: rolled back, the caller decides again', async () => {
      const { prisma, repository } = setup();
      prisma.$executeRaw.mockResolvedValue(1);
      prisma.groupMember.createMany.mockResolvedValue({ count: 0 });

      await expect(repository.join(link, 'u1', 'create', now)).resolves.toBe(
        'changed',
      );
    });
  });

  it('forgets the addresses of invites that expired unused', async () => {
    const { prisma, repository } = setup();
    prisma.groupEmailInvite.updateMany.mockResolvedValue({ count: 3 });

    await expect(repository.forgetExpiredEmails(now)).resolves.toBe(3);
    expect(prisma.groupEmailInvite.updateMany).toHaveBeenCalledWith({
      where: { email: { not: null }, expiresAt: { lte: now } },
      data: { email: null },
    });
  });

  it('a revoked invite loses its address', async () => {
    const { prisma, repository } = setup();
    prisma.groupEmailInvite.updateMany.mockResolvedValue({ count: 1 });

    await repository.revokeEmailInvite('g1', 'i1', now);

    expect(prisma.groupEmailInvite.updateMany).toHaveBeenCalledWith({
      where: { id: 'i1', groupId: 'g1', usedAt: null, revokedAt: null },
      data: { revokedAt: now, email: null },
    });
  });
});
