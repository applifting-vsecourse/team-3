import type { CheckoutSession } from '@/modules/premium/domain/checkout';
import type {
  PaymentRow,
  PremiumRepository,
} from '@/modules/premium/repositories/premium.repository';
import type { Config } from '@/shared/config/config.service';
import { NotFoundException } from '@nestjs/common';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import { CheckoutService } from './checkout.service';
import type {
  PaymentView,
  PremiumService,
  PremiumStatus,
} from './premium.service';
import {
  StripeUnavailableError,
  type StripeCheckoutGateway,
} from './stripe-checkout.gateway';

const now = new Date('2026-12-31T10:00:00.000Z');
const payer = { id: 'u1', email: 'u1@example.test' };

const view: PaymentView = {
  id: 'pay1',
  product: 'plus',
  amount: 99,
  status: 'pending',
  eventId: null,
  createdAt: now,
  confirmedAt: null,
};
const premiumStatus = { plan: 'free' } as unknown as PremiumStatus;

const aRow = (overrides: Partial<PaymentRow> = {}): PaymentRow => ({
  id: 'pay1',
  userId: 'u1',
  type: 'subscription',
  eventId: null,
  amount: 99,
  status: 'pending',
  createdAt: now,
  confirmedAt: null,
  stripeSessionId: 'cs_test_1',
  ...overrides,
});

const aSession = (
  overrides: Partial<CheckoutSession> = {},
): CheckoutSession => ({
  id: 'cs_test_1',
  mode: 'payment',
  livemode: false,
  status: 'open',
  payment_status: 'unpaid',
  currency: 'czk',
  amount_total: 9900,
  client_reference_id: 'pay1',
  metadata: { product: 'plus' },
  ...overrides,
});
const paidSession = aSession({ status: 'complete', payment_status: 'paid' });

type Setup = {
  premium: DeepMockProxy<PremiumService>;
  repository: DeepMockProxy<PremiumRepository>;
  gateway: DeepMockProxy<StripeCheckoutGateway>;
  service: CheckoutService;
};

const setup = ({ isEnabled = true } = {}): Setup => {
  const premium = mockDeep<PremiumService>();
  const repository = mockDeep<PremiumRepository>();
  const gateway: DeepMockProxy<StripeCheckoutGateway> =
    mockDeep<StripeCheckoutGateway>({
      isEnabled,
    } as never);
  const config = { frontendUrl: 'https://hobbyhub.example' } as Config;
  premium.createPayment.mockResolvedValue(view);
  premium.paidView.mockResolvedValue({ payment: view, premium: premiumStatus });
  premium.settlePaid.mockResolvedValue({
    payment: { ...view, status: 'confirmed', confirmedAt: now },
    premium: premiumStatus,
  });
  repository.attachStripeSession.mockResolvedValue(true);
  return {
    premium,
    repository,
    gateway,
    service: new CheckoutService(premium, repository, gateway, config),
  };
};

describe('CheckoutService.gateway', () => {
  it('Stripe with a test key, else the simulation', () => {
    expect(setup().service.gateway).toBe('stripe');
    expect(setup({ isEnabled: false }).service.gateway).toBe('simulated');
  });
});

describe('CheckoutService.start', () => {
  it('a pending payment with the server’s price, a session at Stripe bound to it, and Stripe’s page', async () => {
    const { premium, repository, gateway, service } = setup();
    gateway.createSession.mockResolvedValue({
      session: aSession(),
      url: 'https://checkout.stripe.com/c/pay/cs_test_1',
    });

    await expect(
      service.start('u1', { product: 'plus', origin: 'plans' }),
    ).resolves.toEqual({
      payment: view,
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_1',
    });
    expect(premium.createPayment).toHaveBeenCalledWith('u1', {
      product: 'plus',
      origin: 'plans',
    });
    // the amount and the product are the payment row's, not the browser's
    expect(gateway.createSession).toHaveBeenCalledWith({
      paymentId: 'pay1',
      product: 'plus',
      productName: expect.any(String),
      amount: 99,
      successUrl: 'https://hobbyhub.example/zaplaceno?platba=pay1&odkud=plans',
      cancelUrl: 'https://hobbyhub.example/tarify?platba=zrusena',
    });
    expect(repository.attachStripeSession).toHaveBeenCalledWith(
      'pay1',
      'u1',
      'cs_test_1',
    );
  });

  it('without a test key: the simulated payment, Stripe isn’t called', async () => {
    const { repository, gateway, service } = setup({ isEnabled: false });

    await expect(
      service.start('u1', { product: 'topping', origin: 'plans' }),
    ).resolves.toEqual({ payment: view, checkoutUrl: null });
    expect(gateway.createSession).not.toHaveBeenCalled();
    expect(repository.attachStripeSession).not.toHaveBeenCalled();
  });

  it('Stripe doesn’t answer: the simulated payment, and the payment is bound to no session', async () => {
    const { repository, gateway, service } = setup();
    gateway.createSession.mockRejectedValue(
      new StripeUnavailableError('TimeoutError'),
    );

    await expect(
      service.start('u1', { product: 'plus', origin: 'plans' }),
    ).resolves.toEqual({ payment: view, checkoutUrl: null });
    expect(repository.attachStripeSession).not.toHaveBeenCalled();
  });

  it.each([
    ['a live session', { livemode: true }],
    ['another amount', { amount_total: 100 }],
    ['another currency', { currency: 'eur' }],
    ['another payment', { client_reference_id: 'pay2' }],
    ['an already paid one', { status: 'complete', payment_status: 'paid' }],
  ] as [string, Partial<CheckoutSession>][])(
    'Stripe opened %s: nobody is sent there and nothing is bound',
    async (_, overrides) => {
      const { repository, gateway, service } = setup();
      gateway.createSession.mockResolvedValue({
        session: aSession(overrides),
        url: 'https://checkout.stripe.com/c/pay/cs_test_1',
      });

      await expect(
        service.start('u1', { product: 'plus', origin: 'plans' }),
      ).resolves.toEqual({ payment: view, checkoutUrl: null });
      expect(repository.attachStripeSession).not.toHaveBeenCalled();
    },
  );

  it('the payment couldn’t be bound: nobody is sent to Stripe', async () => {
    const { repository, gateway, service } = setup();
    gateway.createSession.mockResolvedValue({
      session: aSession(),
      url: 'https://checkout.stripe.com/c/pay/cs_test_1',
    });
    repository.attachStripeSession.mockResolvedValue(false);

    await expect(
      service.start('u1', { product: 'plus', origin: 'plans' }),
    ).resolves.toEqual({ payment: view, checkoutUrl: null });
  });

  it('an error that isn’t Stripe’s is not swallowed', async () => {
    const { gateway, service } = setup();
    gateway.createSession.mockRejectedValue(new Error('bug'));

    await expect(
      service.start('u1', { product: 'plus', origin: 'plans' }),
    ).rejects.toThrow('bug');
  });
});

describe('CheckoutService.settle', () => {
  it('paid at Stripe: confirmed by that session, once', async () => {
    const { premium, repository, gateway, service } = setup();
    repository.findPayment.mockResolvedValue(aRow());
    gateway.retrieveSession.mockResolvedValue(paidSession);

    const settled = await service.settle(payer, 'pay1', now);

    expect(settled.state).toBe('paid');
    expect(settled.payment.status).toBe('confirmed');
    expect(repository.findPayment).toHaveBeenCalledWith('pay1', 'u1');
    expect(gateway.retrieveSession).toHaveBeenCalledWith('cs_test_1');
    expect(premium.settlePaid).toHaveBeenCalledTimes(1);
    expect(premium.settlePaid).toHaveBeenCalledWith(
      payer,
      'pay1',
      'cs_test_1',
      now,
    );
  });

  it('already confirmed: paid, without asking Stripe or confirming again', async () => {
    const { premium, repository, gateway, service } = setup();
    repository.findPayment.mockResolvedValue(
      aRow({ status: 'confirmed', confirmedAt: now }),
    );

    await expect(service.settle(payer, 'pay1', now)).resolves.toMatchObject({
      state: 'paid',
    });
    expect(gateway.retrieveSession).not.toHaveBeenCalled();
    expect(premium.settlePaid).not.toHaveBeenCalled();
  });

  it('someone else’s payment is as good as none', async () => {
    const { premium, repository, gateway, service } = setup();
    repository.findPayment.mockResolvedValue(null);

    await expect(service.settle(payer, 'pay1', now)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(gateway.retrieveSession).not.toHaveBeenCalled();
    expect(premium.settlePaid).not.toHaveBeenCalled();
  });

  it('a simulated payment is never settled by coming back: unpaid', async () => {
    const { premium, repository, gateway, service } = setup();
    repository.findPayment.mockResolvedValue(aRow({ stripeSessionId: null }));

    await expect(service.settle(payer, 'pay1', now)).resolves.toMatchObject({
      state: 'unpaid',
    });
    expect(gateway.retrieveSession).not.toHaveBeenCalled();
    expect(premium.settlePaid).not.toHaveBeenCalled();
  });

  it.each([
    ['the payer is still at Stripe', aSession(), 'waiting'],
    [
      'the money isn’t there yet',
      aSession({ status: 'complete', payment_status: 'unpaid' }),
      'waiting',
    ],
    ['the session was given up', aSession({ status: 'expired' }), 'cancelled'],
    ['it is a live session', { ...paidSession, livemode: true }, 'failed'],
    ['the amount differs', { ...paidSession, amount_total: 4900 }, 'failed'],
    ['the currency differs', { ...paidSession, currency: 'eur' }, 'failed'],
    [
      'it is another payment’s',
      { ...paidSession, client_reference_id: 'pay2' },
      'failed',
    ],
    ['it is another session', { ...paidSession, id: 'cs_test_2' }, 'failed'],
    [
      'it is another product',
      { ...paidSession, metadata: { product: 'topping' } },
      'failed',
    ],
  ] as [string, CheckoutSession, string][])(
    'when %s: %s, and nothing is given',
    async (_, session, state) => {
      const { premium, repository, gateway, service } = setup();
      repository.findPayment.mockResolvedValue(aRow());
      gateway.retrieveSession.mockResolvedValue(session);

      await expect(service.settle(payer, 'pay1', now)).resolves.toMatchObject({
        state,
      });
      expect(premium.settlePaid).not.toHaveBeenCalled();
    },
  );

  it('Stripe doesn’t answer: waiting, never confirmed on a guess', async () => {
    const { premium, repository, gateway, service } = setup();
    repository.findPayment.mockResolvedValue(aRow());
    gateway.retrieveSession.mockRejectedValue(
      new StripeUnavailableError('HTTP 503'),
    );

    await expect(service.settle(payer, 'pay1', now)).resolves.toMatchObject({
      state: 'waiting',
    });
    expect(premium.settlePaid).not.toHaveBeenCalled();
  });

  it('two returns at once both ask to confirm; the repository gives it once', async () => {
    const { premium, repository, gateway, service } = setup();
    repository.findPayment.mockResolvedValue(aRow());
    gateway.retrieveSession.mockResolvedValue(paidSession);

    const [first, second] = await Promise.all([
      service.settle(payer, 'pay1', now),
      service.settle(payer, 'pay1', now),
    ]);

    expect([first.state, second.state]).toEqual(['paid', 'paid']);
    // both go through settlePaid, whose confirmPayment changes a pending row only
    // (premium.repository.spec.ts, premium.service.spec.ts)
    expect(premium.settlePaid).toHaveBeenCalledTimes(2);
  });
});

describe('CheckoutService.settlePending', () => {
  it('my payments still waiting at Stripe are settled like „Zaplaceno“ does; the paid ones are counted', async () => {
    const { premium, repository, gateway, service } = setup();
    repository.findPaymentsAtStripe.mockResolvedValue([
      { id: 'pay1' },
      { id: 'pay2' },
    ]);
    repository.findPayment.mockImplementation((id) =>
      Promise.resolve(
        id === 'pay1'
          ? aRow()
          : aRow({ id: 'pay2', stripeSessionId: 'cs_test_2' }),
      ),
    );
    gateway.retrieveSession.mockImplementation((id) =>
      Promise.resolve(
        id === 'cs_test_1'
          ? paidSession
          : aSession({ id: 'cs_test_2', client_reference_id: 'pay2' }),
      ),
    );

    await expect(service.settlePending(payer, now)).resolves.toEqual({
      paid: 1,
    });
    expect(repository.findPaymentsAtStripe).toHaveBeenCalledWith('u1', 3);
    expect(repository.noteStripeChecks).toHaveBeenCalledWith(
      'u1',
      ['pay2'],
      now,
    );
    expect(premium.settlePaid).toHaveBeenCalledTimes(1);
    expect(premium.settlePaid).toHaveBeenCalledWith(
      payer,
      'pay1',
      'cs_test_1',
      now,
    );
  });

  it('Stripe doesn’t answer: nothing is confirmed on a guess', async () => {
    const { premium, repository, gateway, service } = setup();
    repository.findPaymentsAtStripe.mockResolvedValue([{ id: 'pay1' }]);
    repository.findPayment.mockResolvedValue(aRow());
    gateway.retrieveSession.mockRejectedValue(
      new StripeUnavailableError('timeout'),
    );

    await expect(service.settlePending(payer, now)).resolves.toEqual({
      paid: 0,
    });
    expect(premium.settlePaid).not.toHaveBeenCalled();
  });

  it.each([
    ['given up (expired)', aSession({ status: 'expired' })],
    ['still open, not paid', aSession()],
    [
      'complete but unpaid',
      aSession({ status: 'complete', payment_status: 'unpaid' }),
    ],
  ])('a session %s is never taken for paid', async (_, session) => {
    const { premium, repository, gateway, service } = setup();
    repository.findPaymentsAtStripe.mockResolvedValue([{ id: 'pay1' }]);
    repository.findPayment.mockResolvedValue(aRow());
    gateway.retrieveSession.mockResolvedValue(session);

    await expect(service.settlePending(payer, now)).resolves.toEqual({
      paid: 0,
    });
    expect(premium.settlePaid).not.toHaveBeenCalled();
  });

  it('stops asking about an expired session and still shows a cancellation on reload', async () => {
    const { repository, service, gateway, premium } = setup();
    repository.findPayment
      .mockResolvedValueOnce(aRow())
      .mockResolvedValue(aRow({ status: 'rejected' }));
    gateway.retrieveSession.mockResolvedValue(aSession({ status: 'expired' }));
    const first = await service.settle(payer, 'pay1', now);
    expect(first.state).toBe('cancelled');
    expect(repository.expireStripePayment).toHaveBeenCalledWith(
      'u1',
      'pay1',
      'cs_test_1',
    );
    expect((await service.settle(payer, 'pay1', now)).state).toBe('cancelled');
    expect(gateway.retrieveSession).toHaveBeenCalledTimes(1);
    expect(premium.settlePaid).not.toHaveBeenCalled();
  });

  it('without Stripe nothing is read or asked', async () => {
    const { repository, gateway, service } = setup({ isEnabled: false });

    await expect(service.settlePending(payer, now)).resolves.toEqual({
      paid: 0,
    });
    expect(repository.findPaymentsAtStripe).not.toHaveBeenCalled();
    expect(gateway.retrieveSession).not.toHaveBeenCalled();
  });
});
