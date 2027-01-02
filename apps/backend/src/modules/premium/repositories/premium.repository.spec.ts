import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import { PremiumRepository } from './premium.repository';
import { endEventPromotions, refundEventToppings } from './topping-refund';

const now = new Date('2026-11-29T10:00:00.000Z');
const inDays = (days: number): Date =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

type Mocked = DeepMockProxy<PrismaService>;

const setup = (): { prisma: Mocked; repository: PremiumRepository } => {
  const prisma = mockDeep<PrismaService>();
  // the transaction's client is the same mock: what runs inside is checked on it
  prisma.$transaction.mockImplementation(((run: (db: unknown) => unknown) =>
    Promise.resolve(run(prisma))) as never);
  prisma.subscription.findUnique.mockResolvedValue(null);
  prisma.topping.count.mockResolvedValue(0);
  prisma.payment.count.mockResolvedValue(0);
  return { prisma, repository: new PremiumRepository(prisma) };
};

type Used = { plan?: number; starter?: number; purchased?: number };

/** How many of each source were used and not given back, whatever the order of the queries. */
const usedBySource = (used: Used): never => {
  type Args = {
    where: { source: keyof Used; startsAt?: { gte?: Date; lt?: Date } };
  };
  const count = ({ where }: Args): Promise<number> => {
    const spent = used[where.source] ?? 0;
    // the plan's ones of an earlier month given back in this one are another count: none
    return Promise.resolve(where.startsAt?.lt ? 0 : spent);
  };
  return count as never;
};
const STARTER_SPENT = { starter: 3 };

/** The event row `FOR UPDATE` returns, after the advisory lock (the first raw query). */
const withEvent = (
  prisma: Mocked,
  event: Record<string, unknown> | undefined,
  order?: string[],
): void => {
  prisma.$queryRaw.mockImplementation(((strings: TemplateStringsArray) => {
    const sql = strings.join('?');
    if (sql.includes('pg_advisory_xact_lock')) {
      order?.push('lock');
      return Promise.resolve([{ locked: 1 }]);
    }
    order?.push('event');
    return Promise.resolve(event ? [event] : []);
  }) as never);
};

const anEvent = {
  organizerUserId: 'org',
  visibility: 'public',
  status: 'published',
  startsAt: inDays(5),
  promotedUntil: null,
};

describe('PremiumRepository.topEvent (#69)', () => {
  it('locks the user, then the event, checks and writes in one transaction', async () => {
    const { prisma, repository } = setup();
    const order: string[] = [];
    withEvent(prisma, anEvent, order);
    prisma.payment.count.mockResolvedValue(1);
    prisma.topping.count.mockImplementation(usedBySource(STARTER_SPENT));
    prisma.topping.create.mockImplementation((() => {
      order.push('topping');
      return Promise.resolve({});
    }) as never);
    prisma.event.update.mockImplementation((() => {
      order.push('event-update');
      return Promise.resolve({});
    }) as never);

    await expect(repository.topEvent('e1', 'org', now, true)).resolves.toEqual({
      ok: true,
      source: 'purchased',
      endsAt: inDays(3),
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['lock', 'event', 'topping', 'event-update']);
    expect(prisma.topping.create).toHaveBeenCalledWith({
      data: {
        userId: 'org',
        eventId: 'e1',
        source: 'purchased',
        startsAt: now,
        endsAt: inDays(3),
      },
    });
    expect(prisma.event.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { promotedUntil: inDays(3) },
    });
  });

  it('Plus: uses this month’s topping first, counted from the purchase', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, anEvent);
    prisma.subscription.findUnique.mockResolvedValue({
      startedAt: inDays(-5),
      validUntil: inDays(20),
    } as never);
    prisma.topping.count.mockResolvedValueOnce(2).mockResolvedValueOnce(0);
    prisma.payment.count.mockResolvedValue(1);

    await expect(repository.topEvent('e1', 'org', now, true)).resolves.toEqual(
      expect.objectContaining({ ok: true, source: 'plan' }),
    );
    expect(prisma.topping.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ source: 'plan' }),
    });
    expect(prisma.topping.count).toHaveBeenCalledWith({
      where: {
        userId: 'org',
        source: 'plan',
        // since the purchase, not since the 1st
        startsAt: { gte: inDays(-5) },
        refundedAt: null,
      },
    });
  });

  it('another tab used the last free topping: never take a bought one without confirmation', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, anEvent);
    prisma.payment.count.mockResolvedValue(1);
    prisma.topping.count.mockImplementation(usedBySource(STARTER_SPENT));

    await expect(
      repository.topEvent('e1', 'org', now, true, 'starter'),
    ).resolves.toEqual({ ok: false, refusal: 'CREDIT_SOURCE_CHANGED' });
    expect(prisma.topping.create).not.toHaveBeenCalled();
    expect(prisma.event.update).not.toHaveBeenCalled();

    await expect(
      repository.topEvent('e1', 'org', now, true, 'purchased'),
    ).resolves.toMatchObject({ ok: true, source: 'purchased' });
    expect(prisma.topping.create).toHaveBeenCalledTimes(1);
  });

  it('the client cannot choose a bought topping ahead of a free one', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, anEvent);
    prisma.payment.count.mockResolvedValue(1);

    await expect(
      repository.topEvent('e1', 'org', now, true, 'purchased'),
    ).resolves.toEqual({ ok: false, refusal: 'CREDIT_SOURCE_CHANGED' });
    expect(prisma.topping.create).not.toHaveBeenCalled();
  });

  it('no topping left: nothing written (no double spend)', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, anEvent);
    // one bought, one used already (the other tab got there first)
    prisma.payment.count.mockResolvedValue(1);
    prisma.topping.count.mockImplementation(
      usedBySource({ ...STARTER_SPENT, purchased: 1 }),
    );

    await expect(repository.topEvent('e1', 'org', now, true)).resolves.toEqual({
      ok: false,
      refusal: 'NO_TOPPINGS',
    });
    expect(prisma.topping.create).not.toHaveBeenCalled();
    expect(prisma.event.update).not.toHaveBeenCalled();
  });

  it('two tabs, one bought topping, two events: the lock lets only one spend it', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, anEvent);
    prisma.payment.count.mockResolvedValue(1);
    const used = { ...STARTER_SPENT, purchased: 0 };
    prisma.topping.count.mockImplementation(usedBySource(used));
    prisma.topping.create.mockImplementation((async () => {
      used.purchased += 1;
    }) as never);
    // the advisory lock: one transaction after the other, as Postgres runs them
    let queue: Promise<unknown> = Promise.resolve();
    prisma.$transaction.mockImplementation(((
      run: (db: unknown) => Promise<unknown>,
    ) => {
      const result = queue.then(() => run(prisma));
      queue = result.catch(() => undefined);
      return result;
    }) as never);

    const results = await Promise.all([
      repository.topEvent('e1', 'org', now, true),
      repository.topEvent('e2', 'org', now, true),
    ]);

    expect(results).toEqual([
      { ok: true, source: 'purchased', endsAt: inDays(3) },
      { ok: false, refusal: 'NO_TOPPINGS' },
    ]);
    expect(prisma.topping.create).toHaveBeenCalledTimes(1);
    expect(prisma.event.update).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['free ones left: a free one goes, the bought one stays', 2, 'starter'],
    ['the free ones used up: the bought one goes', 3, 'purchased'],
  ])('Free with a bought one, %s', async (_, starter, source) => {
    const { prisma, repository } = setup();
    withEvent(prisma, anEvent);
    prisma.payment.count.mockResolvedValue(1);
    prisma.topping.count.mockImplementation(usedBySource({ starter }));

    await expect(repository.topEvent('e1', 'org', now, true)).resolves.toEqual(
      expect.objectContaining({ ok: true, source }),
    );
    expect(prisma.topping.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ source }),
    });
    // one given back (a cancelled event) is not counted, so it is there again
    expect(prisma.topping.count).toHaveBeenCalledWith({
      where: { userId: 'org', source: 'starter', refundedAt: null },
    });
  });

  it('Plus paid but the paid plan switched off: its toppings are not there', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, anEvent);
    prisma.topping.count.mockImplementation(usedBySource(STARTER_SPENT));
    prisma.subscription.findUnique.mockResolvedValue({
      startedAt: inDays(-5),
      validUntil: inDays(20),
    } as never);

    await expect(repository.topEvent('e1', 'org', now, false)).resolves.toEqual(
      { ok: false, refusal: 'NO_TOPPINGS' },
    );
  });

  it.each([
    ['someone else’s event', anEvent, 'other', 'NOT_ORGANIZER'],
    [
      'an event topped meanwhile (seen under the lock)',
      { ...anEvent, promotedUntil: inDays(1) },
      'org',
      'ALREADY_PROMOTED',
    ],
    ['an unknown event', undefined, 'org', 'NOT_FOUND'],
  ])('refuses %s and writes nothing', async (_, event, userId, refusal) => {
    const { prisma, repository } = setup();
    withEvent(prisma, event);
    prisma.payment.count.mockResolvedValue(5);

    await expect(repository.topEvent('e1', userId, now, true)).resolves.toEqual(
      { ok: false, refusal },
    );
    expect(prisma.topping.create).not.toHaveBeenCalled();
  });
});

describe('PremiumRepository.confirmPayment (#354)', () => {
  it('confirms a pending month of Plus once and extends it by a month', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, undefined);
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    prisma.payment.findFirst.mockResolvedValue({
      type: 'subscription',
      status: 'confirmed',
    } as never);

    await expect(repository.confirmPayment('p1', 'u1', now)).resolves.toBe(
      'confirmed',
    );
    expect(prisma.payment.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', userId: 'u1', status: 'pending' },
      data: { status: 'confirmed', confirmedAt: now },
    });
    const validUntil = new Date('2026-12-29T10:00:00.000Z');
    expect(prisma.subscription.upsert).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      create: { userId: 'u1', startedAt: now, validUntil },
      update: { startedAt: now, validUntil },
    });
  });

  it('a year of Plus extends it by 12 calendar months', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, undefined);
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    prisma.payment.findFirst.mockResolvedValue({
      type: 'subscription_year',
      status: 'confirmed',
    } as never);

    await expect(repository.confirmPayment('p1', 'u1', now)).resolves.toBe(
      'confirmed',
    );
    const validUntil = new Date('2027-11-29T10:00:00.000Z');
    expect(prisma.subscription.upsert).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      create: { userId: 'u1', startedAt: now, validUntil },
      update: { startedAt: now, validUntil },
    });
  });

  it('Plus extended while it runs keeps its start, so the refill keeps its day', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, undefined);
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    prisma.payment.findFirst.mockResolvedValue({
      type: 'subscription',
      status: 'confirmed',
    } as never);
    const startedAt = new Date('2026-11-09T10:00:00.000Z');
    prisma.subscription.findUnique.mockResolvedValue({
      startedAt,
      validUntil: new Date('2026-12-09T10:00:00.000Z'),
    } as never);

    await repository.confirmPayment('p1', 'u1', now);
    expect(prisma.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { startedAt, validUntil: new Date('2027-01-09T10:00:00.000Z') },
      }),
    );
  });

  it('a retry finds it confirmed: the same answer, no second month (idempotent)', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, undefined);
    prisma.payment.updateMany.mockResolvedValue({ count: 0 });
    prisma.payment.findFirst.mockResolvedValue({
      type: 'subscription',
      status: 'confirmed',
    } as never);

    await expect(repository.confirmPayment('p1', 'u1', now)).resolves.toBe(
      'already-confirmed',
    );
    expect(prisma.subscription.upsert).not.toHaveBeenCalled();
  });

  it('a topping needs no write of its own: the confirmed payment is the credit', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, undefined);
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    prisma.payment.findFirst.mockResolvedValue({
      type: 'promotion',
      status: 'confirmed',
    } as never);

    await expect(repository.confirmPayment('p1', 'u1', now)).resolves.toBe(
      'confirmed',
    );
    expect(prisma.subscription.upsert).not.toHaveBeenCalled();
  });

  it('someone else’s or no payment: not found', async () => {
    const { prisma, repository } = setup();
    withEvent(prisma, undefined);
    prisma.payment.updateMany.mockResolvedValue({ count: 0 });
    prisma.payment.findFirst.mockResolvedValue(null);

    await expect(repository.confirmPayment('p1', 'u1', now)).resolves.toBe(
      'not-found',
    );
  });
});

describe('PremiumRepository.toppingCounts – a topping given back next month', () => {
  it('used before the refill, the event cancelled after it: the new month gets it back', async () => {
    const { prisma, repository } = setup();
    const refill = new Date('2026-11-22T11:00:00.000Z');
    const cancelled = new Date('2026-11-23T09:00:00.000Z');
    prisma.topping.updateMany.mockResolvedValue({ count: 1 });

    await refundEventToppings(prisma, ['e1'], cancelled);
    // topped 21. 11. until 24. 11.: still running, so it is given back
    expect(prisma.topping.updateMany).toHaveBeenCalledWith({
      where: {
        eventId: { in: ['e1'] },
        refundedAt: null,
        endsAt: { gt: cancelled },
      },
      data: { refundedAt: cancelled },
    });

    // the new month: 3 used already, and the last month's one given back
    prisma.topping.count
      .mockResolvedValueOnce(3) // plan, this month
      .mockResolvedValueOnce(0) // bought, used
      .mockResolvedValueOnce(1); // plan of an earlier month, given back this month
    await expect(
      repository.toppingCounts('org', refill),
    ).resolves.toMatchObject({
      usedFromPlanThisMonth: 3,
      creditedFromPlanThisMonth: 1,
    });
    expect(prisma.topping.count).toHaveBeenCalledWith({
      where: {
        userId: 'org',
        source: 'plan',
        startsAt: { lt: refill },
        refundedAt: { gte: refill },
      },
    });
  });
});

describe('refundEventToppings', () => {
  it('gives back only the running topping of the event', async () => {
    const { prisma } = setup();
    prisma.topping.updateMany.mockResolvedValue({ count: 1 });

    await refundEventToppings(prisma, ['e1'], now);
    expect(prisma.topping.updateMany).toHaveBeenCalledWith({
      where: { eventId: { in: ['e1'] }, refundedAt: null, endsAt: { gt: now } },
      data: { refundedAt: now },
    });
  });
});

describe('PremiumRepository.promoteEvent (#104)', () => {
  const promoting = (): ReturnType<typeof setup> => {
    const context = setup();
    // the free one used up, unless a test says otherwise
    context.prisma.eventPromotion.count.mockImplementation(
      usedBySource({ starter: 1 }),
    );
    context.prisma.eventPromotion.findMany.mockResolvedValue([]);
    context.prisma.eventPromotion.create.mockResolvedValue({
      id: 'pr1',
    } as never);
    return context;
  };

  it('locks the user and the event, spends a bought one, never tells anyone itself', async () => {
    const { prisma, repository } = promoting();
    const order: string[] = [];
    withEvent(prisma, anEvent, order);
    prisma.payment.count.mockResolvedValue(1);

    await expect(
      repository.promoteEvent('e1', 'org', now, true),
    ).resolves.toEqual({
      ok: true,
      id: 'pr1',
      source: 'purchased',
      endsAt: inDays(3),
    });
    expect(order).toEqual(['lock', 'event']);
    // bought promotions are the confirmed payments of their own type, not a topping's
    expect(prisma.payment.count).toHaveBeenCalledWith({
      where: { userId: 'org', type: 'event_promotion', status: 'confirmed' },
    });
    expect(prisma.eventPromotion.create).toHaveBeenCalledWith({
      data: {
        userId: 'org',
        eventId: 'e1',
        source: 'purchased',
        startsAt: now,
        endsAt: inDays(3),
      },
      select: { id: true },
    });
    // the scheduler tells the audience, not this transaction
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
    // a promotion is not a topping: the lists' order stays
    expect(prisma.event.update).not.toHaveBeenCalled();
  });

  it('Plus: the month’s one first', async () => {
    const { prisma, repository } = promoting();
    withEvent(prisma, anEvent);
    prisma.subscription.findUnique.mockResolvedValue({
      startedAt: inDays(-5),
      validUntil: inDays(20),
    } as never);

    await expect(
      repository.promoteEvent('e1', 'org', now, true),
    ).resolves.toMatchObject({ ok: true, source: 'plan' });
    expect(prisma.eventPromotion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source: 'plan' }),
      }),
    );
  });

  it('the free one goes before a bought one', async () => {
    const { prisma, repository } = promoting();
    withEvent(prisma, anEvent);
    prisma.payment.count.mockResolvedValue(1);
    prisma.eventPromotion.count.mockImplementation(usedBySource({}));

    await expect(
      repository.promoteEvent('e1', 'org', now, true),
    ).resolves.toMatchObject({ ok: true, source: 'starter' });
    expect(prisma.eventPromotion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source: 'starter' }),
      }),
    );
  });

  it('another tab used the free promotion: first ask again, then take the bought one', async () => {
    const { prisma, repository } = promoting();
    withEvent(prisma, anEvent);
    prisma.payment.count.mockResolvedValue(1);

    await expect(
      repository.promoteEvent('e1', 'org', now, true, 'starter'),
    ).resolves.toEqual({ ok: false, refusal: 'CREDIT_SOURCE_CHANGED' });
    expect(prisma.eventPromotion.create).not.toHaveBeenCalled();

    await expect(
      repository.promoteEvent('e1', 'org', now, true, 'purchased'),
    ).resolves.toMatchObject({ ok: true, source: 'purchased' });
    expect(prisma.eventPromotion.create).toHaveBeenCalledTimes(1);
  });

  it('none left: NO_PROMOTIONS, nothing written', async () => {
    const { prisma, repository } = promoting();
    withEvent(prisma, anEvent);

    await expect(
      repository.promoteEvent('e1', 'org', now, true),
    ).resolves.toEqual({ ok: false, refusal: 'NO_PROMOTIONS' });
    expect(prisma.eventPromotion.create).not.toHaveBeenCalled();
  });

  it('one running already: ALREADY_RECOMMENDED, nothing spent', async () => {
    const { prisma, repository } = promoting();
    withEvent(prisma, anEvent);
    prisma.payment.count.mockResolvedValue(1);
    prisma.eventPromotion.findMany.mockResolvedValue([
      { startsAt: inDays(-1), endsAt: inDays(2), refundedAt: null },
    ] as never);

    await expect(
      repository.promoteEvent('e1', 'org', now, true),
    ).resolves.toEqual({ ok: false, refusal: 'ALREADY_RECOMMENDED' });
    expect(prisma.eventPromotion.create).not.toHaveBeenCalled();
  });

  it('Plus paid but the paid plan off: its promotion is not there', async () => {
    const { prisma, repository } = promoting();
    withEvent(prisma, anEvent);
    prisma.subscription.findUnique.mockResolvedValue({
      startedAt: inDays(-5),
      validUntil: inDays(20),
    } as never);

    await expect(
      repository.promoteEvent('e1', 'org', now, false),
    ).resolves.toEqual({ ok: false, refusal: 'NO_PROMOTIONS' });
  });
});

describe('endEventPromotions', () => {
  it('gives back one nobody heard of, and only ends one that reached people', async () => {
    const { prisma } = setup();
    const running = {
      eventId: { in: ['e1'] },
      refundedAt: null,
      endsAt: { gt: now },
    };

    await endEventPromotions(prisma, ['e1'], now);
    expect(prisma.eventPromotion.updateMany.mock.calls).toEqual([
      [{ where: { ...running, notifiedCount: 0 }, data: { refundedAt: now } }],
      // the given back ones are out by now, so these had reached people
      [{ where: running, data: { endsAt: now } }],
    ]);
  });
});

describe('PremiumRepository.starterMembersOnlyUsed', () => {
  it('reads the account’s own count, 0 for no such account', async () => {
    const { prisma, repository } = setup();
    prisma.user.findUnique.mockResolvedValueOnce({
      starterMembersOnlyUsed: 2,
    } as never);
    prisma.user.findUnique.mockResolvedValueOnce(null);

    await expect(repository.starterMembersOnlyUsed('u1')).resolves.toBe(2);
    await expect(repository.starterMembersOnlyUsed('u2')).resolves.toBe(0);
  });
});

describe('PremiumRepository.findPlacements', () => {
  it('only mine, the newest first, without the events a superadmin deactivated', async () => {
    const { prisma, repository } = setup();
    const row = {
      id: 't1',
      startsAt: inDays(-1),
      endsAt: inDays(2),
      refundedAt: null,
      event: {
        id: 'e1',
        title: 'Deskovky',
        status: 'published',
        startsAt: inDays(5),
        visibility: 'public',
        organizerUserId: 'org',
        minParticipants: 2,
        offAppCount: 0,
        imageKey: null,
        activity: { slug: 'deskove-hry' },
        participations: [],
      },
    };
    prisma.event.findFirst.mockResolvedValue({ id: 'e1' } as never);
    prisma.topping.findMany.mockResolvedValue([row] as never);
    prisma.eventPromotion.findMany.mockResolvedValue([]);

    await expect(repository.findPlacements('org')).resolves.toEqual({
      hasOwnEvent: true,
      toppings: [row],
      promotions: [],
    });
    const mine = expect.objectContaining({
      where: {
        userId: 'org',
        event: { status: { in: ['published', 'cancelled'] } },
      },
      orderBy: { startsAt: 'desc' },
    });
    expect(prisma.topping.findMany).toHaveBeenCalledWith(mine);
    expect(prisma.eventPromotion.findMany).toHaveBeenCalledWith(mine);
  });

  it('reads who joined and who waits, not the rejected and the gone', async () => {
    const { prisma, repository } = setup();
    prisma.event.findFirst.mockResolvedValue(null);
    prisma.topping.findMany.mockResolvedValue([]);
    prisma.eventPromotion.findMany.mockResolvedValue([]);

    await repository.findPlacements('org');

    const withPeople = expect.objectContaining({
      select: expect.objectContaining({
        event: {
          select: expect.objectContaining({
            imageKey: true,
            activity: { select: { slug: true } },
            participations: {
              where: { status: { in: ['approved', 'pending'] } },
              select: { userId: true, status: true, approvedAt: true },
            },
          }),
        },
      }),
    });
    expect(prisma.topping.findMany).toHaveBeenCalledWith(withPeople);
    expect(prisma.eventPromotion.findMany).toHaveBeenCalledWith(withPeople);
  });

  it('says when I organize nothing', async () => {
    const { prisma, repository } = setup();
    prisma.event.findFirst.mockResolvedValue(null);
    prisma.topping.findMany.mockResolvedValue([]);
    prisma.eventPromotion.findMany.mockResolvedValue([]);

    await expect(repository.findPlacements('org')).resolves.toEqual({
      hasOwnEvent: false,
      toppings: [],
      promotions: [],
    });
  });
});
