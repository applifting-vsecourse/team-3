import { PrismaService } from '@/core/prisma/prisma.service';
import {
  decideHideGroup,
  decideUnhideGroup,
} from '@/modules/admin/domain/group-moderation';
import { mockDeep } from 'jest-mock-extended';
import { GroupModerationRepository } from './group-moderation.repository';

const now = new Date('2026-12-07T10:00:00.000Z');

const setup = (
  status: 'active' | 'inactive' | 'hidden' | null,
): {
  prisma: ReturnType<typeof mockDeep<PrismaService>>;
  repository: GroupModerationRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  // the transaction client is the same mock
  prisma.$transaction.mockImplementation(((
    run: (tx: PrismaService) => Promise<unknown>,
  ) => run(prisma)) as never);
  prisma.group.findUnique.mockResolvedValue(
    (status ? { status, name: 'Běžci z Letné' } : null) as never,
  );
  prisma.report.updateMany.mockResolvedValue({ count: 2 });
  prisma.event.findMany.mockResolvedValue([
    { id: 'e1' },
    { id: 'e2' },
  ] as never);
  prisma.event.updateManyAndReturn.mockResolvedValue([
    { id: 'e1' },
    { id: 'e2' },
  ] as never);
  prisma.moderationAction.create.mockResolvedValue({ id: 'm1' } as never);
  prisma.groupMember.count.mockResolvedValue(1);
  prisma.groupMember.findMany.mockResolvedValue([
    { user: { email: 'spravce@example.com' } },
  ] as never);
  return { prisma, repository: new GroupModerationRepository(prisma) };
};

describe('GroupModerationRepository.hideGroup (#71)', () => {
  it('locks the group, hides it and writes hide_group with who, why and the reports', async () => {
    const { prisma, repository } = setup('active');

    await expect(
      repository.hideGroup('g1', 'admin1', 'Spam', now, decideHideGroup),
    ).resolves.toEqual({
      decision: { ok: true },
      hidden: {
        name: 'Běžci z Letné',
        adminEmails: ['spravce@example.com'],
        upcomingCount: 2,
      },
    });

    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.group.update).toHaveBeenCalledWith({
      where: { id: 'g1' },
      data: { status: 'hidden', deactivatedAt: now },
    });
    expect(prisma.moderationAction.create).toHaveBeenCalledWith({
      data: {
        type: 'hide_group',
        targetType: 'group',
        targetId: 'g1',
        reason: 'Spam',
        adminId: 'admin1',
        reportCount: 2,
      },
      select: { id: true },
    });
  });

  it('hides the upcoming published events under it and resolves their reports too', async () => {
    const { prisma, repository } = setup('active');

    await repository.hideGroup('g1', 'admin1', 'Spam', now, decideHideGroup);

    expect(prisma.event.findMany).toHaveBeenCalledWith({
      where: { groupId: 'g1', status: 'published', startsAt: { gt: now } },
      select: { id: true },
    });
    expect(prisma.event.updateManyAndReturn).toHaveBeenCalledWith({
      where: { id: { in: ['e1', 'e2'] }, status: 'published' },
      data: { status: 'hidden' },
      select: { id: true },
    });
    expect(prisma.moderationAction.createMany).toHaveBeenCalledWith({
      data: ['e1', 'e2'].map((id) => ({
        type: 'hide_event',
        targetType: 'event',
        targetId: id,
        reason: 'Spam',
        adminId: 'admin1',
        parentId: 'm1',
      })),
    });
    expect(prisma.report.updateMany).toHaveBeenCalledWith({
      where: {
        status: 'open',
        OR: [
          { targetType: 'group', targetId: 'g1' },
          { targetType: 'event', targetId: 'e1' },
          { targetType: 'event', targetId: 'e2' },
        ],
      },
      data: {
        status: 'resolved',
        resolvedAt: now,
        resolvedById: 'admin1',
        resolutionNote: 'Spam',
      },
    });
  });

  it('locks the events after the group; one cancelled meanwhile is not written as hidden', async () => {
    const { prisma, repository } = setup('active');
    // the organizer cancelled e1 between the read and the lock
    prisma.event.updateManyAndReturn.mockResolvedValue([{ id: 'e2' }] as never);

    const result = await repository.hideGroup(
      'g1',
      'admin1',
      'Spam',
      now,
      decideHideGroup,
    );

    expect(
      prisma.$executeRaw.mock.calls.map(([sql, id]) => [
        (sql as unknown as TemplateStringsArray).join('?'),
        id,
      ]),
    ).toEqual([
      ['SELECT 1 FROM "group" WHERE "id" = ? FOR UPDATE', 'g1'],
      ['SELECT 1 FROM "event" WHERE "id" = ? FOR UPDATE', 'e1'],
      ['SELECT 1 FROM "event" WHERE "id" = ? FOR UPDATE', 'e2'],
    ]);
    expect(result?.hidden?.upcomingCount).toBe(1);
    expect(prisma.moderationAction.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ targetId: 'e2' })],
    });
  });

  it('writes nothing for a group its admin deactivated', async () => {
    const { prisma, repository } = setup('inactive');

    await expect(
      repository.hideGroup('g1', 'admin1', 'Spam', now, decideHideGroup),
    ).resolves.toEqual({
      decision: { ok: false, refusal: 'GROUP_INACTIVE' },
      hidden: null,
    });
    expect(prisma.group.update).not.toHaveBeenCalled();
    expect(prisma.moderationAction.create).not.toHaveBeenCalled();
  });

  it('null for no such group', async () => {
    const { repository } = setup(null);

    await expect(
      repository.hideGroup('g1', 'admin1', 'Spam', now, decideHideGroup),
    ).resolves.toBeNull();
  });
});

describe('GroupModerationRepository.unhideGroup (#71)', () => {
  it('activates the group, marks hide_group reverted and publishes the events it hid', async () => {
    const { prisma, repository } = setup('hidden');
    prisma.moderationAction.findMany
      .mockResolvedValueOnce([{ id: 'm1' }] as never)
      .mockResolvedValueOnce([
        { id: 'm2', targetId: 'e1' },
        { id: 'm3', targetId: 'e2' },
      ] as never)
      // no organizer is blocked
      .mockResolvedValueOnce([] as never);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', organizerUserId: 'u1' },
      { id: 'e2', organizerUserId: 'u2' },
    ] as never);

    await expect(
      repository.unhideGroup('g1', 'admin1', now, decideUnhideGroup),
    ).resolves.toEqual({ ok: true });

    expect(prisma.group.update).toHaveBeenCalledWith({
      where: { id: 'g1' },
      data: { status: 'active', deactivatedAt: null },
    });
    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['m1'] } },
      data: { revertedAt: now, revertedById: 'admin1' },
    });
    // only those still hidden: one restored by hand or cancelled meanwhile stays so
    expect(prisma.event.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['e1', 'e2'] }, status: 'hidden' },
      data: { status: 'published' },
    });
    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['m2', 'm3'] } },
      data: { revertedAt: now, revertedById: 'admin1' },
    });
  });

  it('an event whose organizer was blocked meanwhile stays hidden and moves under the block (review #706)', async () => {
    const { prisma, repository } = setup('hidden');
    prisma.moderationAction.findMany
      .mockResolvedValueOnce([{ id: 'm1' }] as never)
      .mockResolvedValueOnce([
        { id: 'm2', targetId: 'e1' },
        { id: 'm3', targetId: 'e2' },
      ] as never)
      // u2 blocked with „Jen deaktivovat“ after the group was deactivated: e2 was hidden
      // already, so the block didn't take it
      .mockResolvedValueOnce([
        { id: 'block1', targetId: 'u2', reason: 'Spam' },
      ] as never);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', organizerUserId: 'u1' },
      { id: 'e2', organizerUserId: 'u2' },
    ] as never);

    await expect(
      repository.unhideGroup('g1', 'admin1', now, decideUnhideGroup),
    ).resolves.toEqual({ ok: true });

    // the organizers' blocks read under their locks, after the group's; the event last
    const locks = prisma.$executeRaw.mock.calls.map(([sql]) =>
      (sql as unknown as TemplateStringsArray).join('?'),
    );
    expect(locks).toEqual([
      'SELECT 1 FROM "group" WHERE "id" = ? FOR UPDATE',
      'SELECT 1 FROM "user" WHERE "id" = ? FOR SHARE',
      'SELECT 1 FROM "user" WHERE "id" = ? FOR SHARE',
      'SELECT 1 FROM "event" WHERE "id" = ? FOR UPDATE',
    ]);
    expect(prisma.moderationAction.findMany).toHaveBeenLastCalledWith({
      where: {
        type: 'block_user',
        targetType: 'user',
        targetId: { in: ['u1', 'u2'] },
        revertedAt: null,
      },
      select: { id: true, targetId: true, reason: true },
    });
    // QA-A025: nobody signs up for a blocked organizer's event
    expect(prisma.event.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['e1'] }, status: 'hidden' },
      data: { status: 'published' },
    });
    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['m2'] } },
      data: { revertedAt: now, revertedById: 'admin1' },
    });
    // comes back with the unblocking, with the block's reason in the detail
    expect(prisma.moderationAction.update).toHaveBeenCalledWith({
      where: { id: 'm3' },
      data: { parentId: 'block1', reason: 'Organizátor je zablokovaný: Spam' },
    });
  });

  it('refuses a group left without an admin, changing nothing (review #706)', async () => {
    const { prisma, repository } = setup('hidden');
    prisma.groupMember.count.mockResolvedValue(0);

    await expect(
      repository.unhideGroup('g1', 'admin1', now, decideUnhideGroup),
    ).resolves.toEqual({ ok: false, refusal: 'GROUP_WITHOUT_ADMIN' });
    expect(prisma.groupMember.count).toHaveBeenCalledWith({
      where: { groupId: 'g1', role: 'admin', status: 'active' },
    });
    expect(prisma.group.update).not.toHaveBeenCalled();
    expect(prisma.moderationAction.updateMany).not.toHaveBeenCalled();
  });

  it('refuses a group that is not hidden', async () => {
    const { prisma, repository } = setup('active');

    await expect(
      repository.unhideGroup('g1', 'admin1', now, decideUnhideGroup),
    ).resolves.toEqual({ ok: false, refusal: 'GROUP_NOT_HIDDEN' });
    expect(prisma.group.update).not.toHaveBeenCalled();
  });
});
