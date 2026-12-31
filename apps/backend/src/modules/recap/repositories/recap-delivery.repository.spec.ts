import type { PrismaService } from '@/core/prisma/prisma.service';
import { parseRecapPeriod } from '@/modules/recap/domain/recap-period';
import { mockDeep } from 'jest-mock-extended';
import { RecapDeliveryRepository } from './recap-delivery.repository';

const now = new Date('2026-12-01T08:00:00Z');

describe('RecapDeliveryRepository', () => {
  it('writes the upozornění only for whom the log had none yet', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation(((
      work: (tx: PrismaService) => Promise<unknown>,
    ) => work(prisma)) as never);
    prisma.notificationLog.createManyAndReturn.mockResolvedValue([
      { userId: 'u2' },
    ] as never);

    await new RecapDeliveryRepository(prisma).notify(
      '2026-11',
      ['u1', 'u2'],
      now,
    );

    expect(prisma.notificationLog.createManyAndReturn).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [
        {
          userId: 'u2',
          type: 'month_recap',
          targetType: 'user',
          targetId: '2026-11',
          text: 'Tvůj listopad v kostce je tady.',
          createdAt: now,
        },
      ],
    });
  });

  it('asks for the current address only of who may still get it', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.user.findFirst.mockResolvedValueOnce({
      email: 'new@example.com',
    } as never);
    const repository = new RecapDeliveryRepository(prisma);
    const period = parseRecapPeriod('2026-11')!;

    expect(await repository.findAddress(period, 'u1')).toBe('new@example.com');
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'u1',
        emailRecap: true,
        emailVerified: true,
        createdAt: { lt: period.to },
        onboardingCompletedAt: { not: null },
        deletedAt: null,
        blockedAt: null,
      },
      select: { email: true },
    });
    prisma.user.findFirst.mockResolvedValueOnce(null);
    expect(await repository.findAddress(period, 'u1')).toBeNull();
  });

  it('leaves out the e-mails already sent, in one query', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.notificationLog.findMany.mockResolvedValue([
      { key: 'month-recap:2026-11:u1' },
    ] as never);
    const repository = new RecapDeliveryRepository(prisma);

    expect(await repository.findWaiting('2026-11', ['u1', 'u2'], now)).toEqual([
      'u2',
    ]);
    expect(prisma.notificationLog.findMany).toHaveBeenCalledTimes(1);
    expect(await repository.findWaiting('2026-11', [], now)).toEqual([]);
    expect(prisma.notificationLog.findMany).toHaveBeenCalledTimes(1);
  });
});
