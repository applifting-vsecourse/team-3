import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import { FriendRequestLimitRepository } from './request-limit.repository';

const since = new Date('2026-11-22T23:00:00.000Z');
const now = new Date('2026-11-23T10:00:00.000Z');

const setup = (): {
  prisma: DeepMockProxy<PrismaService>;
  repository: FriendRequestLimitRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  // the transaction's client is the same mock: what runs inside is checked on it
  prisma.$transaction.mockImplementation(((run: (db: unknown) => unknown) =>
    Promise.resolve(run(prisma))) as never);
  prisma.friendRequestLog.count.mockResolvedValue(0);
  prisma.friendship.createMany.mockResolvedValue({ count: 1 });
  prisma.friendship.updateMany.mockResolvedValue({ count: 1 });
  return { prisma, repository: new FriendRequestLimitRepository(prisma) };
};

describe('FriendRequestLimitRepository (#84)', () => {
  it('counts the user’s own log of sent requests since the moment (a cancel deletes the row and its notification, not the log)', async () => {
    const { prisma, repository } = setup();
    prisma.friendRequestLog.count.mockResolvedValue(5);

    await expect(repository.sentSince('a', since)).resolves.toBe(5);
    expect(prisma.friendRequestLog.count).toHaveBeenCalledWith({
      where: { requesterId: 'a', createdAt: { gte: since } },
    });
  });

  it('locks the requester first, then counts and writes in the same transaction', async () => {
    const { prisma, repository } = setup();
    const order: string[] = [];
    prisma.$queryRaw.mockImplementation((() => {
      order.push('lock');
      return Promise.resolve([{ locked: 1 }]);
    }) as never);
    prisma.friendRequestLog.count.mockImplementation((() => {
      order.push('count');
      return Promise.resolve(0);
    }) as never);
    prisma.friendship.createMany.mockImplementation((() => {
      order.push('write');
      return Promise.resolve({ count: 1 });
    }) as never);
    prisma.friendRequestLog.create.mockImplementation((() => {
      order.push('log');
      return Promise.resolve({});
    }) as never);

    await expect(
      repository.limited('a', 'b', 'create', since, now),
    ).resolves.toBe('written');
    expect(order).toEqual(['lock', 'count', 'write', 'log']);
    expect(prisma.friendRequestLog.create).toHaveBeenCalledWith({
      data: { requesterId: 'a', createdAt: now, fromDeck: false },
    });
    expect(prisma.friendship.createMany).toHaveBeenCalledWith({
      data: [{ requesterId: 'a', addresseeId: 'b', pairKey: 'a:b' }],
      skipDuplicates: true,
    });
  });

  it('at 20 today nothing is written', async () => {
    const { prisma, repository } = setup();
    prisma.friendRequestLog.count.mockResolvedValue(20);

    await expect(
      repository.limited('a', 'b', 'create', since, now),
    ).resolves.toBe('limit');
    expect(prisma.friendship.createMany).not.toHaveBeenCalled();
    expect(prisma.friendRequestLog.create).not.toHaveBeenCalled();
  });

  it('the plan’s limit (#473): at 20 a Plus account may still ask, at 50 not', async () => {
    const { prisma, repository } = setup();
    prisma.friendRequestLog.count.mockResolvedValue(20);
    prisma.friendship.createMany.mockResolvedValue({ count: 1 });

    await expect(
      repository.limited('a', 'b', 'create', since, now, 'plus'),
    ).resolves.toBe('written');
    prisma.friendRequestLog.count.mockResolvedValue(50);
    await expect(
      repository.limited('a', 'c', 'create', since, now, 'plus'),
    ).resolves.toBe('limit');
  });

  it('a pair that got a row meanwhile is reported as unchanged', async () => {
    const { prisma, repository } = setup();
    prisma.friendship.createMany.mockResolvedValue({ count: 0 });

    await expect(
      repository.limited('a', 'b', 'create', since, now),
    ).resolves.toBe('unchanged');
    expect(prisma.friendRequestLog.create).not.toHaveBeenCalled();
  });

  it('a request sent again turns the rejected row round and counts too', async () => {
    const { prisma, repository } = setup();

    await expect(
      repository.limited('b', 'a', 'resend', since, now),
    ).resolves.toBe('written');
    expect(prisma.friendship.updateMany).toHaveBeenCalledWith({
      where: {
        pairKey: 'a:b',
        requesterId: 'a',
        addresseeId: 'b',
        status: 'rejected',
      },
      data: {
        requesterId: 'b',
        addresseeId: 'a',
        status: 'pending',
        acceptedAt: null,
        createdAt: now,
      },
    });
    expect(prisma.friendRequestLog.create).toHaveBeenCalledWith({
      data: { requesterId: 'b', createdAt: now, fromDeck: false },
    });
  });

  it('two requests at once at 19: the lock lets one through, the other hits the limit', async () => {
    const { prisma, repository } = setup();
    let rows = 19;
    // the advisory lock: one transaction of the requester at a time
    let queue = Promise.resolve();
    prisma.$transaction.mockImplementation(((
      run: (db: unknown) => Promise<unknown>,
    ) => {
      const result = queue.then(() => run(prisma));
      queue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    }) as never);
    prisma.friendRequestLog.count.mockImplementation((() =>
      Promise.resolve(rows)) as never);
    prisma.friendRequestLog.create.mockImplementation((() => {
      rows += 1;
      return Promise.resolve({});
    }) as never);

    const results = await Promise.all([
      repository.limited('a', 'b', 'create', since, now),
      repository.limited('a', 'c', 'create', since, now),
    ]);

    expect(results.sort()).toEqual(['limit', 'written']);
    expect(rows).toBe(20);
  });

  it('from Najdi parťáka: the deck’s quota counts only deck requests and logs the request as one (#354)', async () => {
    const { prisma, repository } = setup();
    prisma.friendRequestLog.count
      .mockResolvedValueOnce(5) // all of today's, under the spam limit
      .mockResolvedValueOnce(2); // from the deck, under the quota of 3

    await expect(
      repository.limited('a', 'b', 'create', since, now, 'free', { quota: 3 }),
    ).resolves.toBe('written');
    expect(prisma.friendRequestLog.count).toHaveBeenLastCalledWith({
      where: { requesterId: 'a', createdAt: { gte: since }, fromDeck: true },
    });
    expect(prisma.friendRequestLog.create).toHaveBeenCalledWith({
      data: { requesterId: 'a', createdAt: now, fromDeck: true },
    });
  });

  it('from Najdi parťáka: the quota used up is the limit, nothing written', async () => {
    const { prisma, repository } = setup();
    prisma.friendRequestLog.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(3);

    await expect(
      repository.limited('a', 'b', 'create', since, now, 'free', { quota: 3 }),
    ).resolves.toBe('limit');
    expect(prisma.friendship.createMany).not.toHaveBeenCalled();
    expect(prisma.friendRequestLog.create).not.toHaveBeenCalled();
  });

  it('from Najdi parťáka without a quota (Plus): only the spam limit, still logged as from the deck', async () => {
    const { prisma, repository } = setup();
    prisma.friendRequestLog.count.mockResolvedValue(10);

    await expect(
      repository.limited('a', 'b', 'create', since, now, 'plus', {
        quota: null,
      }),
    ).resolves.toBe('written');
    expect(prisma.friendRequestLog.count).toHaveBeenCalledTimes(1);
    expect(prisma.friendRequestLog.create).toHaveBeenCalledWith({
      data: { requesterId: 'a', createdAt: now, fromDeck: true },
    });
  });
});
