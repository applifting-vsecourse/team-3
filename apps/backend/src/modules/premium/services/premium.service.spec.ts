import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { BackgroundWork } from '@/core/shutdown/background-work';
import { PromotionNotificationService } from '@/modules/notification/services/promotion-notification.service';
import type { PlusSubscription } from '@/modules/premium/domain/plan';
import { PremiumRepository } from '@/modules/premium/repositories/premium.repository';
import type { Config } from '@/shared/config/config.service';
import { HttpException } from '@nestjs/common';
import { mock, type MockProxy } from 'jest-mock-extended';
import { PremiumService } from './premium.service';

// react-email's render needs react-dom loaded dynamically, which jest can't;
// the „html“ here is the props as JSON, as in the notification tests
jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn(async (_component: unknown, props: unknown) =>
    JSON.stringify(props),
  ),
}));

const now = new Date('2026-11-29T10:00:00.000Z');
const inDays = (days: number): Date =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

/** Plus bought on 9. 11., so its month runs until 9. 12. */
const startedAt = new Date('2026-11-09T10:00:00.000Z');
const refill = new Date('2026-12-09T10:00:00.000Z');
const plusUntil = (validUntil: Date): PlusSubscription => ({
  startedAt,
  validUntil,
});

const setup = (
  isEnabled = true,
): {
  repository: MockProxy<PremiumRepository>;
  service: PremiumService;
  notifier: MockProxy<PromotionNotificationService>;
  email: MockProxy<EmailService>;
  background: BackgroundWork;
} => {
  const repository = mock<PremiumRepository>();
  const notifier = mock<PromotionNotificationService>();
  const email = mock<EmailService>();
  const background = new BackgroundWork();
  repository.plusSubscription.mockResolvedValue(null);
  repository.toppingCounts.mockResolvedValue({
    usedFromPlanThisMonth: 0,
    creditedFromPlanThisMonth: 0,
    starterUsed: 0,
    purchasedPaid: 0,
    purchasedUsed: 0,
  });
  repository.promotionCounts.mockResolvedValue({
    usedFromPlanThisMonth: 0,
    creditedFromPlanThisMonth: 0,
    starterUsed: 0,
    purchasedPaid: 0,
    purchasedUsed: 0,
  });
  repository.starterMembersOnlyUsed.mockResolvedValue(0);
  repository.findToppingEvent.mockResolvedValue({
    organizerUserId: 'org',
    visibility: 'public',
    status: 'published',
    startsAt: inDays(5),
    promotedUntil: null,
  });
  return {
    repository,
    notifier,
    email,
    background,
    service: new PremiumService(
      repository,
      {
        premiumEnabled: isEnabled,
        frontendUrl: 'https://hobbyhub.example',
      } as Config,
      notifier,
      email,
      background,
    ),
  };
};

const failure = async (
  promise: Promise<unknown>,
): Promise<{ status: number; code: string }> => {
  const error = (await promise.catch(
    (caught: unknown) => caught,
  )) as HttpException;
  return {
    status: error.getStatus(),
    code: (error.getResponse() as { code: string }).code,
  };
};

const pending = {
  id: 'p1',
  userId: 'org',
  type: 'promotion' as const,
  eventId: 'e1',
  amount: 49,
  status: 'pending' as const,
  createdAt: now,
  confirmedAt: null,
};
const card = { cardNumber: '4242 4242 4242 4242', expiry: '12/34', cvc: '123' };
const org = { id: 'org', email: 'org@example.cz' };

describe('PremiumService.status (Můj profil, #354)', () => {
  it('Plus: 3 this month minus the used, the bought ones, the refill a month after the purchase', async () => {
    const { repository, service } = setup();
    repository.plusSubscription.mockResolvedValue(plusUntil(inDays(20)));
    repository.toppingCounts.mockResolvedValue({
      usedFromPlanThisMonth: 1,
      creditedFromPlanThisMonth: 0,
      starterUsed: 0,
      purchasedPaid: 1,
      purchasedUsed: 0,
    });

    await expect(service.status('org', now)).resolves.toEqual({
      plan: 'plus',
      plusValidUntil: inDays(20),
      toppings: {
        fromPlan: 2,
        starter: 3,
        purchased: 1,
        total: 6,
        refillsAt: refill,
      },
      // 1 promotion a month in Plus (#104), unused yet
      promotions: {
        fromPlan: 1,
        starter: 1,
        purchased: 0,
        total: 2,
        refillsAt: refill,
      },
      refillsIfExtendedAt: null,
      starterMembersOnlyLeft: 3,
    });
    // both counted since the purchase, not since the 1st
    expect(repository.toppingCounts).toHaveBeenCalledWith('org', startedAt);
    expect(repository.promotionCounts).toHaveBeenCalledWith('org', startedAt);
  });

  it('Plus ending with its month: when it would refill if extended', async () => {
    const { repository, service } = setup();
    repository.plusSubscription.mockResolvedValue(plusUntil(refill));

    await expect(service.status('org', now)).resolves.toMatchObject({
      plan: 'plus',
      toppings: { refillsAt: null },
      promotions: { refillsAt: null },
      refillsIfExtendedAt: refill,
    });
  });

  it('an ended Plus is Free and its date isn’t shown', async () => {
    const { repository, service } = setup();
    repository.plusSubscription.mockResolvedValue(plusUntil(inDays(-1)));

    await expect(service.status('org', now)).resolves.toMatchObject({
      plan: 'free',
      plusValidUntil: null,
      toppings: { fromPlan: 0, refillsAt: null },
    });
  });

  it('Free: what is left of the free start, and Plus does not change it', async () => {
    const { repository, service } = setup();
    repository.starterMembersOnlyUsed.mockResolvedValue(2);
    const left = {
      toppings: { starter: 3 },
      promotions: { starter: 1 },
      starterMembersOnlyLeft: 1,
    };

    await expect(service.status('org', now)).resolves.toMatchObject({
      plan: 'free',
      ...left,
    });
    repository.plusSubscription.mockResolvedValue(plusUntil(inDays(20)));
    await expect(service.status('org', now)).resolves.toMatchObject({
      plan: 'plus',
      ...left,
    });
  });

  it('plans: the free numbers come from the API, for the texts', () => {
    expect(setup().service.plans()).toMatchObject({
      starterToppings: 3,
      starterPromotions: 1,
      starterMembersOnlyEvents: 3,
    });
  });

  it('planOf: Free for everybody while the paid plan is off, without asking the database', async () => {
    const { repository, service } = setup(false);

    await expect(service.planOf('org', now)).resolves.toBe('free');
    expect(repository.plusSubscription).not.toHaveBeenCalled();
  });
});

describe('PremiumService payments (#354)', () => {
  it('the price is the server’s, never the client’s', async () => {
    const { repository, service } = setup();
    repository.createPayment.mockResolvedValue({
      ...pending,
      type: 'subscription',
      amount: 149,
      eventId: null,
    });

    await service.createPayment('org', { product: 'plus' });
    expect(repository.createPayment).toHaveBeenCalledWith({
      userId: 'org',
      type: 'subscription',
      amount: 149,
      eventId: null,
    });
  });

  it('a payment from an event’s topping dialog keeps the event to return to', async () => {
    const { repository, service } = setup();
    repository.createPayment.mockResolvedValue(pending);

    await expect(
      service.createPayment('org', { product: 'topping', eventId: 'e1' }),
    ).resolves.toMatchObject({ product: 'topping', amount: 49, eventId: 'e1' });
    expect(repository.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'promotion', amount: 49, eventId: 'e1' }),
    );
  });

  it('someone else’s event can’t be the return point', async () => {
    const { repository, service } = setup();

    await expect(
      failure(
        service.createPayment('stranger', {
          product: 'topping',
          eventId: 'e1',
        }),
      ),
    ).resolves.toEqual({ status: 404, code: 'EVENT_NOT_FOUND' });
    expect(repository.createPayment).not.toHaveBeenCalled();
  });

  it('the test card confirms the payment and sends „Platba proběhla“ once', async () => {
    const { repository, service, email, background } = setup();
    repository.findPayment
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce({
        ...pending,
        status: 'confirmed',
        confirmedAt: now,
      });
    repository.confirmPayment.mockResolvedValue('confirmed');

    await expect(
      service.confirmPayment(org, 'p1', card, now),
    ).resolves.toMatchObject({ payment: { status: 'confirmed' } });
    expect(repository.confirmPayment).toHaveBeenCalledWith('p1', 'org', now);
    await background.drain();
    expect(email.sendEmail).toHaveBeenCalledTimes(1);
    const [to, subject, html] = email.sendEmail.mock.calls[0];
    expect(to).toBe('org@example.cz');
    expect(subject).toBe('Platba proběhla: 1 topování akce');
    // never the card
    expect(html).not.toContain('4242');
    expect(html).toContain('https://hobbyhub.example/profil');
  });

  it('a year of Plus: the price is 1 490 Kč and the e-mail says until when Plus lasts', async () => {
    const { repository, service, email, background } = setup();
    const yearly = {
      ...pending,
      type: 'subscription_year' as const,
      amount: 1490,
      eventId: null,
    };
    repository.createPayment.mockResolvedValue(yearly);
    await expect(
      service.createPayment('org', { product: 'plus_year' }),
    ).resolves.toMatchObject({ product: 'plus_year', amount: 1490 });
    expect(repository.createPayment).toHaveBeenCalledWith({
      userId: 'org',
      type: 'subscription_year',
      amount: 1490,
      eventId: null,
    });

    repository.findPayment.mockResolvedValueOnce(yearly).mockResolvedValueOnce({
      ...yearly,
      status: 'confirmed',
      confirmedAt: now,
    });
    repository.confirmPayment.mockResolvedValue('confirmed');
    repository.plusSubscription.mockResolvedValue(
      plusUntil(new Date('2027-11-29T10:00:00.000Z')),
    );

    await service.confirmPayment(org, 'p1', card, now);
    await background.drain();
    const [, subject, html] = email.sendEmail.mock.calls[0];
    expect(subject).toBe('Platba proběhla: Tarif Plus na rok');
    expect(html).toContain('29. 11. 2027');
  });

  it("the payment doesn't wait for the e-mail: the mail server may hang", async () => {
    const { repository, service, email, background } = setup();
    repository.findPayment
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce({
        ...pending,
        status: 'confirmed',
        confirmedAt: now,
      });
    repository.confirmPayment.mockResolvedValue('confirmed');
    email.sendEmail.mockReturnValue(new Promise(() => undefined));

    await expect(
      service.confirmPayment(org, 'p1', card, now),
    ).resolves.toMatchObject({ payment: { status: 'confirmed' } });

    await background.drain(50);
    expect(email.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('a failed e-mail never fails the payment', async () => {
    const { repository, service, email, background } = setup();
    repository.findPayment
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce({
        ...pending,
        status: 'confirmed',
        confirmedAt: now,
      });
    repository.confirmPayment.mockResolvedValue('confirmed');
    email.sendEmail.mockRejectedValue(new Error('SMTP down'));

    await expect(
      service.confirmPayment(org, 'p1', card, now),
    ).resolves.toMatchObject({ payment: { status: 'confirmed' } });
    // and the failure ends in the log, not as an unhandled rejection
    await expect(background.drain()).resolves.toBeUndefined();
    expect(email.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('a concurrent retry that finds it confirmed in the transaction sends no e-mail', async () => {
    const { repository, service, email, background } = setup();
    repository.findPayment
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce({
        ...pending,
        status: 'confirmed',
        confirmedAt: now,
      });
    repository.confirmPayment.mockResolvedValue('already-confirmed');

    await service.confirmPayment(org, 'p1', card, now);
    await background.drain();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('the decline card: 402 CARD_DECLINED, the payment stays pending to try again', async () => {
    const { repository, service } = setup();
    repository.findPayment.mockResolvedValue(pending);

    await expect(
      failure(
        service.confirmPayment(
          org,
          'p1',
          { ...card, cardNumber: '4000 0000 0000 0002' },
          now,
        ),
      ),
    ).resolves.toEqual({ status: 402, code: 'CARD_DECLINED' });
    expect(repository.confirmPayment).not.toHaveBeenCalled();
  });

  it('a real card number: 400 TEST_CARD_ONLY', async () => {
    const { repository, service } = setup();
    repository.findPayment.mockResolvedValue(pending);

    await expect(
      failure(
        service.confirmPayment(
          org,
          'p1',
          { ...card, cardNumber: '5555 5555 5555 4444' },
          now,
        ),
      ),
    ).resolves.toEqual({ status: 400, code: 'TEST_CARD_ONLY' });
  });

  it('paying a confirmed payment again changes nothing and answers success (idempotent)', async () => {
    const { repository, service, email, background } = setup();
    repository.findPayment.mockResolvedValue({
      ...pending,
      status: 'confirmed',
      confirmedAt: now,
    });

    await expect(
      service.confirmPayment(org, 'p1', card, now),
    ).resolves.toMatchObject({ payment: { status: 'confirmed' } });
    expect(repository.confirmPayment).not.toHaveBeenCalled();
    await background.drain();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('someone else’s payment is 404', async () => {
    const { repository, service } = setup();
    repository.findPayment.mockResolvedValue(null);

    await expect(
      failure(service.confirmPayment(org, 'p1', card, now)),
    ).resolves.toEqual({ status: 404, code: 'PAYMENT_NOT_FOUND' });
  });
});

describe('PremiumService topping (#69)', () => {
  it('the dialog: may top, until when, how many left', async () => {
    const { repository, service } = setup();
    repository.plusSubscription.mockResolvedValue(plusUntil(inDays(20)));

    await expect(service.toppingState('org', 'e1', now)).resolves.toEqual({
      refusal: null,
      promotedUntil: null,
      endsAtIfToppedNow: inDays(3),
      plan: 'plus',
      refillsIfExtendedAt: null,
      toppings: expect.objectContaining({ fromPlan: 3, starter: 3, total: 6 }),
    });
  });

  it('one paid month: the dialogs say when it would refill if Plus was extended', async () => {
    const { repository, service } = setup();
    repository.plusSubscription.mockResolvedValue(plusUntil(refill));
    const event = {
      organizerUserId: 'org',
      visibility: 'public',
      status: 'published',
      startsAt: inDays(5),
      promotedUntil: null,
    } as const;
    repository.findToppingEvent.mockResolvedValue(event);
    repository.findPromotionEvent.mockResolvedValue({
      ...event,
      maxParticipants: 8,
      offAppCount: 0,
      approvedCount: 3,
      recommendedUntil: null,
    });

    await expect(service.toppingState('org', 'e1', now)).resolves.toMatchObject(
      { refillsIfExtendedAt: refill, toppings: { refillsAt: null } },
    );
    await expect(
      service.promotionState('org', 'e1', now),
    ).resolves.toMatchObject({
      refillsIfExtendedAt: refill,
      promotions: { refillsAt: null },
    });
  });

  it('already topped: until when', async () => {
    const { repository, service } = setup();
    repository.promotionCounts.mockResolvedValue({
      usedFromPlanThisMonth: 0,
      creditedFromPlanThisMonth: 0,
      starterUsed: 0,
      purchasedPaid: 0,
      purchasedUsed: 0,
    });
    repository.findToppingEvent.mockResolvedValue({
      organizerUserId: 'org',
      visibility: 'public',
      status: 'published',
      startsAt: inDays(5),
      promotedUntil: inDays(2),
    });

    await expect(service.toppingState('org', 'e1', now)).resolves.toMatchObject(
      { refusal: 'ALREADY_PROMOTED', promotedUntil: inDays(2) },
    );
  });

  it('only the organizer: anyone else gets 403 and learns nothing', async () => {
    const { service } = setup();

    await expect(
      failure(service.toppingState('admin', 'e1', now)),
    ).resolves.toEqual({ status: 403, code: 'NOT_ORGANIZER' });
  });

  it('an unknown event is 404', async () => {
    const { repository, service } = setup();
    repository.findToppingEvent.mockResolvedValue(null);

    await expect(
      failure(service.toppingState('org', 'e1', now)),
    ).resolves.toEqual({ status: 404, code: 'EVENT_NOT_FOUND' });
  });

  it('topping answers until when and what is left', async () => {
    const { repository, service } = setup();
    repository.topEvent.mockResolvedValue({
      ok: true,
      source: 'purchased',
      endsAt: inDays(3),
    });

    await expect(
      service.topEvent('org', 'e1', 'purchased', now),
    ).resolves.toMatchObject({
      promotedUntil: inDays(3),
      source: 'purchased',
    });
    expect(repository.topEvent).toHaveBeenCalledWith(
      'e1',
      'org',
      now,
      true,
      'purchased',
    );
  });

  it.each([
    ['NO_TOPPINGS', 402],
    ['CREDIT_SOURCE_CHANGED', 409],
    ['NOT_ORGANIZER', 403],
    ['EVENT_STARTED', 409],
    ['EVENT_NOT_PUBLISHED', 409],
    ['EVENT_NOT_PUBLIC', 409],
    ['ALREADY_PROMOTED', 409],
  ] as const)('%s → %s', async (refusal, status) => {
    const { repository, service } = setup();
    repository.topEvent.mockResolvedValue({ ok: false, refusal });

    await expect(
      failure(service.topEvent('org', 'e1', 'purchased', now)),
    ).resolves.toEqual({
      status,
      code: refusal,
    });
  });
});

describe('PremiumService promotion (#104)', () => {
  const promotionEvent = {
    organizerUserId: 'org',
    visibility: 'public',
    status: 'published',
    startsAt: inDays(5),
    maxParticipants: 8,
    offAppCount: 0,
    approvedCount: 3,
    recommendedUntil: null,
  };

  it('the dialog: may be promoted, until when, the promotions left', async () => {
    const { repository, service } = setup();
    repository.findPromotionEvent.mockResolvedValue(promotionEvent);
    repository.plusSubscription.mockResolvedValue(plusUntil(inDays(20)));

    await expect(
      service.promotionState('org', 'e1', now),
    ).resolves.toMatchObject({
      refusal: null,
      recommendedUntil: null,
      endsAtIfPromotedNow: inDays(3),
      promotions: { fromPlan: 1, starter: 1, total: 2 },
      plan: 'plus',
    });
  });

  it('a running promotion: refused and until when', async () => {
    const { repository, service } = setup();
    repository.findPromotionEvent.mockResolvedValue({
      ...promotionEvent,
      recommendedUntil: inDays(2),
    });

    await expect(
      service.promotionState('org', 'e1', now),
    ).resolves.toMatchObject({
      refusal: 'ALREADY_RECOMMENDED',
      recommendedUntil: inDays(2),
      endsAtIfPromotedNow: null,
    });
  });

  it('somebody else learns nothing: 403; no event 404', async () => {
    const { repository, service } = setup();
    repository.findPromotionEvent.mockResolvedValueOnce(promotionEvent);
    await expect(
      failure(service.promotionState('eva', 'e1', now)),
    ).resolves.toEqual({
      status: 403,
      code: 'NOT_ORGANIZER',
    });
    repository.findPromotionEvent.mockResolvedValueOnce(null);
    await expect(
      failure(service.promotionState('org', 'e1', now)),
    ).resolves.toEqual({
      status: 404,
      code: 'EVENT_NOT_FOUND',
    });
  });

  it('promoting starts the scheduler after the write, never sends in the request', async () => {
    const { repository, service, notifier } = setup();
    repository.promoteEvent.mockResolvedValue({
      ok: true,
      id: 'pr1',
      source: 'purchased',
      endsAt: inDays(3),
    });

    await expect(
      service.promoteEvent('org', 'e1', undefined, now),
    ).resolves.toMatchObject({
      recommendedUntil: inDays(3),
      source: 'purchased',
    });
    expect(repository.promoteEvent).toHaveBeenCalledWith(
      'e1',
      'org',
      now,
      true,
      undefined,
    );
    expect(notifier.schedule).toHaveBeenCalledTimes(1);
  });

  it('a change of promotion source returns 409 and schedules nothing', async () => {
    const { repository, service, notifier } = setup();
    repository.promoteEvent.mockResolvedValue({
      ok: false,
      refusal: 'CREDIT_SOURCE_CHANGED',
    });

    await expect(
      failure(service.promoteEvent('org', 'e1', 'starter', now)),
    ).resolves.toEqual({ status: 409, code: 'CREDIT_SOURCE_CHANGED' });
    expect(repository.promoteEvent).toHaveBeenCalledWith(
      'e1',
      'org',
      now,
      true,
      'starter',
    );
    expect(notifier.schedule).not.toHaveBeenCalled();
  });

  it('none left: 402 NO_PROMOTIONS, nothing scheduled', async () => {
    const { repository, service, notifier } = setup();
    repository.promoteEvent.mockResolvedValue({
      ok: false,
      refusal: 'NO_PROMOTIONS',
    });

    await expect(
      failure(service.promoteEvent('org', 'e1', undefined, now)),
    ).resolves.toEqual({
      status: 402,
      code: 'NO_PROMOTIONS',
    });
    expect(notifier.schedule).not.toHaveBeenCalled();
  });

  it('the price of one promotion is the server’s', async () => {
    const { repository, service } = setup();
    repository.createPayment.mockResolvedValue({
      ...pending,
      type: 'event_promotion',
      amount: 99,
    });

    await expect(
      service.createPayment('org', { product: 'promotion', eventId: 'e1' }),
    ).resolves.toMatchObject({ product: 'promotion', amount: 99 });
    expect(repository.createPayment).toHaveBeenCalledWith({
      userId: 'org',
      type: 'event_promotion',
      amount: 99,
      eventId: 'e1',
    });
  });
});

describe('PremiumService.placements', () => {
  it('my toppings and promotions in one overview, what runs and what is over', async () => {
    const { repository, service } = setup();
    const event = {
      id: 'e1',
      title: 'Deskovky',
      status: 'published',
      startsAt: inDays(5),
      cancelledAt: null,
      visibility: 'public',
      organizerUserId: 'org',
      minParticipants: 1,
      offAppCount: 0,
      imageKey: null,
      activity: { slug: 'deskove-hry' },
      participations: [
        { userId: 'guest', status: 'approved', approvedAt: inDays(-7) },
      ],
    };
    repository.findPlacements.mockResolvedValue({
      hasOwnEvent: true,
      toppings: [
        {
          id: 't1',
          startsAt: inDays(-9),
          endsAt: inDays(-6),
          refundedAt: null,
          event,
        },
      ],
      promotions: [
        {
          id: 'p1',
          startsAt: inDays(-1),
          endsAt: inDays(2),
          refundedAt: null,
          event,
        },
      ],
    });
    const shown = {
      id: 'e1',
      title: 'Deskovky',
      imageKey: null,
      activity: { slug: 'deskove-hry' },
    };
    const state = {
      isRefunded: false,
      isCutShort: false,
      pendingCount: 0,
      missingToMin: 0,
      canMakeVisible: false,
    };

    await expect(service.placements('org', now)).resolves.toEqual({
      hasOwnEvent: true,
      placements: [
        {
          id: 'p1',
          kind: 'promotion',
          event: shown,
          startsAt: inDays(-1),
          endsAt: inDays(2),
          isRunning: true,
          newPeople: 0,
          ...state,
        },
        {
          id: 't1',
          kind: 'topping',
          event: shown,
          startsAt: inDays(-9),
          endsAt: inDays(-6),
          isRunning: false,
          newPeople: 1,
          ...state,
        },
      ],
    });
    expect(repository.findPlacements).toHaveBeenCalledWith('org');
  });

  it('the offer to make an event visible again is for its organizer only', async () => {
    const { repository, service } = setup();
    repository.findPlacements.mockResolvedValue({
      hasOwnEvent: true,
      toppings: [
        {
          id: 't1',
          startsAt: inDays(-9),
          endsAt: inDays(-6),
          refundedAt: null,
          event: {
            id: 'e1',
            title: 'Deskovky',
            status: 'published',
            startsAt: inDays(5),
            cancelledAt: null,
            visibility: 'public',
            organizerUserId: 'org',
            minParticipants: 3,
            offAppCount: 0,
            imageKey: null,
            activity: { slug: 'deskove-hry' },
            participations: [],
          },
        },
      ],
      promotions: [],
    });

    const mine = await service.placements('org', now);
    const handedOver = await service.placements('payer', now);

    expect(mine.placements[0]?.canMakeVisible).toBe(true);
    expect(handedOver.placements[0]?.canMakeVisible).toBe(false);
  });
});
