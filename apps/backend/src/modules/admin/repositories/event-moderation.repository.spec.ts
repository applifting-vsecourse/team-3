import { PrismaService } from '@/core/prisma/prisma.service';
import {
  decideHide,
  decideUnhide,
} from '@/modules/admin/domain/event-moderation';
import { mockDeep } from 'jest-mock-extended';
import { EventModerationRepository } from './event-moderation.repository';

const now = new Date('2026-11-20T10:00:00.000Z');

const setup = (
  status: 'published' | 'cancelled' | 'hidden' | 'deleted' | null,
  groupStatus: 'active' | 'inactive' | 'hidden' | null = null,
): {
  prisma: ReturnType<typeof mockDeep<PrismaService>>;
  repository: EventModerationRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  // the transaction client is the same mock
  prisma.$transaction.mockImplementation(((
    run: (tx: PrismaService) => Promise<unknown>,
  ) => run(prisma)) as never);
  prisma.event.findUnique.mockResolvedValue(
    (status
      ? {
          status,
          groupId: groupStatus ? 'g1' : null,
          group: groupStatus ? { status: groupStatus } : null,
        }
      : null) as never,
  );
  prisma.report.updateMany.mockResolvedValue({ count: 0 });
  return { prisma, repository: new EventModerationRepository(prisma) };
};

describe('EventModerationRepository.hideEvent (#308)', () => {
  it('locks the event, hides it and writes hide_event with who and why', async () => {
    const { prisma, repository } = setup('published');

    await expect(
      repository.hideEvent('e1', 'admin1', 'Podvod', now, decideHide),
    ).resolves.toEqual({ ok: true });

    expect(prisma.$executeRaw).toHaveBeenCalled();
    expect(prisma.event.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { status: 'hidden' },
    });
    expect(prisma.moderationAction.create).toHaveBeenCalledWith({
      data: {
        type: 'hide_event',
        targetType: 'event',
        targetId: 'e1',
        reason: 'Podvod',
        adminId: 'admin1',
        reportCount: 0,
      },
    });
  });

  it('resolves the event’s open reports in the same transaction (#71)', async () => {
    const { prisma, repository } = setup('published');

    await repository.hideEvent('e1', 'admin1', 'Podvod', now, decideHide);

    expect(prisma.report.updateMany).toHaveBeenCalledWith({
      where: {
        status: 'open',
        OR: [{ targetType: 'event', targetId: 'e1' }],
      },
      data: {
        status: 'resolved',
        resolvedAt: now,
        resolvedById: 'admin1',
        resolutionNote: 'Podvod',
      },
    });
  });

  it('a refused deactivation writes nothing', async () => {
    const { prisma, repository } = setup('cancelled');

    await expect(
      repository.hideEvent('e1', 'admin1', 'Podvod', now, decideHide),
    ).resolves.toEqual({ ok: false, refusal: 'EVENT_CANCELLED' });
    expect(prisma.event.update).not.toHaveBeenCalled();
    expect(prisma.moderationAction.create).not.toHaveBeenCalled();
    expect(prisma.report.updateMany).not.toHaveBeenCalled();
  });

  it.each([null, 'deleted'] as const)(
    'an event that is %s is null (404)',
    async (status) => {
      const { prisma, repository } = setup(status);

      await expect(
        repository.hideEvent('e1', 'admin1', 'Podvod', now, decideHide),
      ).resolves.toBeNull();
      expect(prisma.moderationAction.create).not.toHaveBeenCalled();
    },
  );
});

describe('EventModerationRepository.unhideEvent (#308)', () => {
  it('publishes the event again and marks its deactivation reverted', async () => {
    const { prisma, repository } = setup('hidden');

    await expect(
      repository.unhideEvent('e1', 'admin2', now, decideUnhide),
    ).resolves.toEqual({ ok: true });

    expect(prisma.event.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { status: 'published' },
    });
    expect(prisma.moderationAction.updateMany).toHaveBeenCalledWith({
      where: {
        type: 'hide_event',
        targetType: 'event',
        targetId: 'e1',
        revertedAt: null,
      },
      data: { revertedAt: now, revertedById: 'admin2' },
    });
  });

  it('an event that is not deactivated stays as it is', async () => {
    const { prisma, repository } = setup('published');

    await expect(
      repository.unhideEvent('e1', 'admin2', now, decideUnhide),
    ).resolves.toEqual({ ok: false, refusal: 'EVENT_NOT_HIDDEN' });
    expect(prisma.event.update).not.toHaveBeenCalled();
    expect(prisma.moderationAction.updateMany).not.toHaveBeenCalled();
  });

  it('an event of a group the superadmin deactivated stays hidden (review #706)', async () => {
    const { prisma, repository } = setup('hidden', 'hidden');

    await expect(
      repository.unhideEvent('e1', 'admin2', now, decideUnhide),
    ).resolves.toEqual({ ok: false, refusal: 'EVENT_GROUP_HIDDEN' });
    expect(prisma.event.update).not.toHaveBeenCalled();
    expect(prisma.moderationAction.updateMany).not.toHaveBeenCalled();
  });

  it('locks the group before the event, as deactivating the group does (review #706)', async () => {
    const { prisma, repository } = setup('hidden', 'active');

    await expect(
      repository.unhideEvent('e1', 'admin2', now, decideUnhide),
    ).resolves.toEqual({ ok: true });

    const locks = prisma.$executeRaw.mock.calls.map(([sql]) =>
      (sql as unknown as TemplateStringsArray).join('?'),
    );
    expect(locks).toEqual([
      'SELECT 1 FROM "group" WHERE "id" = ? FOR SHARE',
      'SELECT 1 FROM "event" WHERE "id" = ? FOR UPDATE',
    ]);
  });

  it('an event without a group locks only itself', async () => {
    const { prisma, repository } = setup('hidden');

    await repository.unhideEvent('e1', 'admin2', now, decideUnhide);

    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it('no event, no lock and no change', async () => {
    const { prisma, repository } = setup(null);

    await expect(
      repository.unhideEvent('e1', 'admin2', now, decideUnhide),
    ).resolves.toBeNull();
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
    expect(prisma.event.update).not.toHaveBeenCalled();
  });
});
