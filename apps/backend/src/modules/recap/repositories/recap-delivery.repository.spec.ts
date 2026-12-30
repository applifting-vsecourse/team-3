import type { PrismaService } from '@/core/prisma/prisma.service';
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
});
