import { PrismaService } from '@/core/prisma/prisma.service';
import { promotionAudienceWhere } from '@/modules/premium/domain/promotion';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import {
  duePromotionsWhere,
  PromotionNotificationRepository,
} from './promotion-notification.repository';

const now = new Date('2026-12-01T10:00:00.000Z');
const event = {
  id: 'e1',
  title: 'Volejbal',
  startsAt: new Date('2026-12-05T16:00:00.000Z'),
  activityId: 'a-volejbal',
  organizerUserId: 'org',
  lat: 50.0833,
  lng: 14.45,
};

const setup = (
  notifiedAt: Date | null = null,
): {
  prisma: DeepMockProxy<PrismaService>;
  repository: PromotionNotificationRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  prisma.$transaction.mockImplementation(((run: (db: unknown) => unknown) =>
    Promise.resolve(run(prisma))) as never);
  prisma.$queryRaw.mockImplementation(((strings: TemplateStringsArray) =>
    Promise.resolve(
      strings.join('?').includes('pg_advisory_xact_lock')
        ? [{ locked: 1 }]
        : [{ notifiedAt }],
    )) as never);
  prisma.eventPromotion.findFirst.mockResolvedValue({ event } as never);
  return { prisma, repository: new PromotionNotificationRepository(prisma) };
};

describe('duePromotionsWhere (#104)', () => {
  it('running, the event published, public and ahead, and something left to do', () => {
    expect(duePromotionsWhere(now)).toEqual({
      refundedAt: null,
      startsAt: { lte: now },
      endsAt: { gt: now },
      event: {
        status: 'published',
        visibility: 'public',
        startsAt: { gt: now },
      },
      OR: [{ notifiedAt: null }, { emailedAt: null }],
    });
  });
});

describe('PromotionNotificationRepository.notifyAudience (#104)', () => {
  it('the audience within the okolí, nearest first, upozornění and „told“ in one transaction', async () => {
    const { prisma, repository } = setup();
    prisma.user.findMany.mockResolvedValue([
      // ~11 km
      { id: 'mid', homeLocality: { lat: 50.1833, lng: 14.45 } },
      // ~33 km: in the box's corner, out of the circle
      { id: 'far', homeLocality: { lat: 50.2933, lng: 14.78 } },
      { id: 'near', homeLocality: { lat: 50.0843, lng: 14.45 } },
    ] as never);

    await expect(repository.notifyAudience('pr1', now)).resolves.toBe(2);

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: promotionAudienceWhere(event) }),
    );
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: ['near', 'mid'].map((userId) => ({
        userId,
        type: 'event_promoted',
        targetType: 'event',
        targetId: 'e1',
        text: 'Promovaná akce podle tvých zájmů kousek od tebe: „Volejbal“, so 5. 12. v 17:00',
        createdAt: now,
      })),
    });
    expect(prisma.eventPromotion.update).toHaveBeenCalledWith({
      where: { id: 'pr1' },
      data: { notifiedAt: now, notifiedCount: 2 },
    });
  });

  it('nobody lives in the okolí: done, and nobody counts as told', async () => {
    const { prisma, repository } = setup();
    prisma.user.findMany.mockResolvedValue([]);

    await expect(repository.notifyAudience('pr1', now)).resolves.toBe(0);
    expect(prisma.eventPromotion.update).toHaveBeenCalledWith({
      where: { id: 'pr1' },
      data: { notifiedAt: now, notifiedCount: 0 },
    });
  });

  it('told already (a second instance, a retry): nothing written again', async () => {
    const { prisma, repository } = setup(new Date('2026-12-01T09:00:00.000Z'));

    await expect(repository.notifyAudience('pr1', now)).resolves.toBeNull();
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
    expect(prisma.eventPromotion.update).not.toHaveBeenCalled();
  });

  it('cancelled meanwhile (no longer due): nobody told', async () => {
    const { prisma, repository } = setup();
    prisma.eventPromotion.findFirst.mockResolvedValue(null);

    await expect(repository.notifyAudience('pr1', now)).resolves.toBeNull();
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });
});

describe('PromotionNotificationRepository.claimEmail – the weekly limit (#104)', () => {
  it('the last promotion e-mail to the user goes to the rule; a no claims nothing', async () => {
    const { prisma, repository } = setup();
    const lastAt = new Date('2026-11-28T10:00:00.000Z');
    prisma.notificationLog.findFirst.mockResolvedValue({
      sentAt: lastAt,
    } as never);
    prisma.notificationLog.count.mockResolvedValue(0);
    const allowed = jest.fn(() => false);

    await expect(
      repository.claimEmail(
        { promotionId: 'pr1', eventId: 'e1', userId: 'u1' },
        now,
        allowed,
      ),
    ).resolves.toEqual({ kind: 'limited' });
    expect(allowed).toHaveBeenCalledWith(lastAt);
    expect(prisma.notificationLog.createMany).not.toHaveBeenCalled();
    // under the user's lock: two promotions at once can't both pass
    expect(
      prisma.$queryRaw.mock.calls.some(([strings]) =>
        (strings as TemplateStringsArray)
          .join('?')
          .includes('pg_advisory_xact_lock'),
      ),
    ).toBe(true);
  });

  it('another promotion e-mail being sent right now counts as sent now', async () => {
    const { prisma, repository } = setup();
    prisma.notificationLog.findFirst.mockResolvedValue(null);
    prisma.notificationLog.count.mockResolvedValue(1);
    const allowed = jest.fn(() => false);

    await repository.claimEmail(
      { promotionId: 'pr1', eventId: 'e1', userId: 'u1' },
      now,
      allowed,
    );
    expect(allowed).toHaveBeenCalledWith(now);
  });

  it('allowed: claimed in the shared send log, under its own key', async () => {
    const { prisma, repository } = setup();
    prisma.notificationLog.findFirst.mockResolvedValue(null);
    prisma.notificationLog.count.mockResolvedValue(0);
    prisma.notificationLog.updateMany.mockResolvedValue({ count: 1 });

    const claim = await repository.claimEmail(
      { promotionId: 'pr1', eventId: 'e1', userId: 'u1' },
      now,
      () => true,
    );
    expect(claim.kind).toBe('claimed');
    expect(prisma.notificationLog.createMany).toHaveBeenCalledWith({
      data: {
        key: 'event-promoted:pr1:u1',
        type: 'event-promoted',
        eventId: 'e1',
        userId: 'u1',
      },
      skipDuplicates: true,
    });
  });
});
