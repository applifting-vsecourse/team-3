import { PrismaService } from '@/core/prisma/prisma.service';
import { STARTER_MEMBERS_ONLY_EVENTS } from '@/modules/premium/domain/starter';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import { claimMembersOnlyEvent } from './members-only-claim';

const now = new Date('2026-12-30T10:00:00.000Z');
const inDays = (days: number): Date =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

/** The account's counter behind the conditional update, as Postgres applies it. */
const setup = (
  used: number,
  plusValidUntil: Date | null = null,
): { prisma: DeepMockProxy<PrismaService>; used: () => number } => {
  const prisma = mockDeep<PrismaService>();
  let current = used;
  prisma.subscription.findUnique.mockResolvedValue(
    (plusValidUntil ? { validUntil: plusValidUntil } : null) as never,
  );
  prisma.user.updateMany.mockImplementation((async () => {
    if (current >= STARTER_MEMBERS_ONLY_EVENTS) return { count: 0 };
    current += 1;
    return { count: 1 };
  }) as never);
  return { prisma, used: () => current };
};

describe('claimMembersOnlyEvent', () => {
  it('without Plus counts the event, with the check and the count in one update', async () => {
    const { prisma } = setup(0);

    await expect(claimMembersOnlyEvent(prisma, 'u1', now)).resolves.toBe(true);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'u1',
        starterMembersOnlyUsed: { lt: STARTER_MEMBERS_ONLY_EVENTS },
      },
      data: { starterMembersOnlyUsed: { increment: 1 } },
    });
  });

  it('two tabs and one left: only one gets it', async () => {
    const { prisma, used } = setup(STARTER_MEMBERS_ONLY_EVENTS - 1);

    const results = await Promise.all([
      claimMembersOnlyEvent(prisma, 'u1', now),
      claimMembersOnlyEvent(prisma, 'u1', now),
    ]);

    expect(results).toEqual([true, false]);
    expect(used()).toBe(STARTER_MEMBERS_ONLY_EVENTS);
  });

  it('with Plus never counts, also once the starter ones are used up', async () => {
    const { prisma } = setup(STARTER_MEMBERS_ONLY_EVENTS, inDays(5));

    await expect(claimMembersOnlyEvent(prisma, 'u1', now)).resolves.toBe(true);
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('Plus that ended is no Plus: the starter ones count again', async () => {
    const { prisma, used } = setup(1, inDays(-1));

    await expect(claimMembersOnlyEvent(prisma, 'u1', now)).resolves.toBe(true);
    expect(used()).toBe(2);
  });
});
