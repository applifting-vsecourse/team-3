import {
  checkoutReturnUrls,
  isStripeCheckoutUrl,
  isTestSecretKey,
  judgeSession,
  type CheckoutSession,
} from './checkout';

const payment = {
  id: 'pay1',
  amount: 99,
  product: 'plus',
  stripeSessionId: 'cs_test_1',
};

const aSession = (
  overrides: Partial<CheckoutSession> = {},
): CheckoutSession => ({
  id: 'cs_test_1',
  mode: 'payment',
  livemode: false,
  status: 'complete',
  payment_status: 'paid',
  currency: 'czk',
  amount_total: 9900,
  client_reference_id: 'pay1',
  metadata: { product: 'plus' },
  ...overrides,
});

describe('isTestSecretKey', () => {
  it('takes a test-mode secret key only', () => {
    expect(isTestSecretKey('sk_test_51AbCdEfGh')).toBe(true);
  });

  it.each([
    ['a live key', 'sk_live_51AbCdEfGh'],
    ['a restricted live key', 'rk_live_51AbCdEfGh'],
    ['a publishable key', 'pk_test_51AbCdEfGh'],
    ['nothing', undefined],
    ['an empty value', ''],
    ['a key with something after it', 'sk_test_51AbCdEfGh\nsk_live_x'],
  ])('not %s', (_, key) => {
    expect(isTestSecretKey(key)).toBe(false);
  });
});

describe('checkoutReturnUrls', () => {
  const urls = (
    origin: Parameters<typeof checkoutReturnUrls>[2],
    eventId: string | null = null,
  ): ReturnType<typeof checkoutReturnUrls> =>
    checkoutReturnUrls(
      'https://hobbyhub.example',
      { id: 'pay1', eventId },
      origin,
    );

  it('success is the app’s own „Zaplaceno“ with the payment’s id and the origin', () => {
    expect(urls('plans').successUrl).toBe(
      'https://hobbyhub.example/zaplaceno?platba=pay1&odkud=plans',
    );
  });

  it.each([
    ['plans', null, 'https://hobbyhub.example/tarify?platba=zrusena'],
    ['partners', null, 'https://hobbyhub.example/partaci?platba=zrusena'],
    ['profile', null, 'https://hobbyhub.example/profil?platba=zrusena'],
    ['event', 'e1', 'https://hobbyhub.example/akce/e1?platba=zrusena'],
    ['event', null, 'https://hobbyhub.example/tarify?platba=zrusena'],
    [
      'topping',
      'e1',
      'https://hobbyhub.example/akce/e1?topovat=1&platba=zrusena',
    ],
    [
      'promotion',
      'e1',
      'https://hobbyhub.example/akce/e1?propagovat=1&platba=zrusena',
    ],
    ['topping', null, 'https://hobbyhub.example/tarify?platba=zrusena'],
  ] as const)(
    'cancelled from %s (event %s) returns to %s',
    (origin, eventId, url) => {
      expect(urls(origin, eventId).cancelUrl).toBe(url);
    },
  );

  it('an event’s id can’t lead out of the app', () => {
    const { cancelUrl } = urls('event', '../../evil.example/x?y=1');
    const url = new URL(cancelUrl);

    expect(url.origin).toBe('https://hobbyhub.example');
    expect(url.pathname.startsWith('/akce/')).toBe(true);
  });

  it('carries no Stripe session id and no personal data', () => {
    const { successUrl, cancelUrl } = urls('event', 'e1');

    expect(successUrl + cancelUrl).not.toMatch(/cs_|session|@|sk_/i);
  });
});

describe('isStripeCheckoutUrl', () => {
  it('only Stripe’s hosted page over https', () => {
    expect(
      isStripeCheckoutUrl('https://checkout.stripe.com/c/pay/cs_test_1'),
    ).toBe(true);
    expect(
      isStripeCheckoutUrl('http://checkout.stripe.com/c/pay/cs_test_1'),
    ).toBe(false);
    expect(
      isStripeCheckoutUrl('https://checkout.stripe.com.evil.example/c'),
    ).toBe(false);
    expect(isStripeCheckoutUrl('javascript:alert(1)')).toBe(false);
    expect(isStripeCheckoutUrl(null)).toBe(false);
  });
});

describe('judgeSession', () => {
  it('complete and paid, and everything is ours: paid', () => {
    expect(judgeSession(aSession(), payment)).toBe('paid');
  });

  it('the payer is still there: open', () => {
    expect(
      judgeSession(
        aSession({ status: 'open', payment_status: 'unpaid' }),
        payment,
      ),
    ).toBe('open');
  });

  it('complete but the money isn’t there yet: open, nothing is given', () => {
    expect(judgeSession(aSession({ payment_status: 'unpaid' }), payment)).toBe(
      'open',
    );
  });

  it('given up: expired', () => {
    expect(
      judgeSession(
        aSession({ status: 'expired', payment_status: 'unpaid' }),
        payment,
      ),
    ).toBe('expired');
  });

  it.each([
    ['another session', { id: 'cs_test_2' }],
    ['another payment’s session', { client_reference_id: 'pay2' }],
    ['a live session', { livemode: true }],
    ['another currency', { currency: 'eur' }],
    ['another amount', { amount_total: 100 }],
    ['an amount in crowns, not haléře', { amount_total: 99 }],
    ['no amount', { amount_total: null }],
    ['a subscription, not a payment', { mode: 'subscription' }],
    ['another product', { metadata: { product: 'plus_year' } }],
    ['no metadata', { metadata: null }],
  ] as [string, Partial<CheckoutSession>][])(
    '%s: a mismatch even when paid',
    (_, overrides) => {
      expect(judgeSession(aSession(overrides), payment)).toBe('mismatch');
    },
  );

  it('a payment that never went to Stripe matches no session', () => {
    expect(
      judgeSession(aSession(), { ...payment, stripeSessionId: null }),
    ).toBe('mismatch');
  });
});
