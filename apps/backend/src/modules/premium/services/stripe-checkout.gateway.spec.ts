import type { Config } from '@/shared/config/config.service';
import {
  StripeCheckoutGateway,
  StripeUnavailableError,
} from './stripe-checkout.gateway';

const KEY = 'sk_test_51AbCdEfGhIj';

const stripeSession = {
  id: 'cs_test_1',
  object: 'checkout.session',
  livemode: false,
  mode: 'payment',
  status: 'open',
  payment_status: 'unpaid',
  currency: 'czk',
  amount_total: 9900,
  client_reference_id: 'pay1',
  metadata: { product: 'plus' },
  url: 'https://checkout.stripe.com/c/pay/cs_test_1',
};

const checkout = {
  paymentId: 'pay1',
  product: 'plus',
  productName: 'HobbyHub Plus na měsíc',
  amount: 99,
  successUrl: 'https://hobbyhub.example/zaplaceno?platba=pay1&odkud=plans',
  cancelUrl: 'https://hobbyhub.example/tarify?platba=zrusena',
};

const answer = (body: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  }) as Response;

// an explicit undefined is „no key“, so the default can't be a parameter default
const setup = (
  ...key: [string | undefined] | []
): {
  fetchMock: jest.Mock<Promise<Response>, [string, RequestInit]>;
  gateway: StripeCheckoutGateway;
} => {
  const stripeSecretKey = key.length === 0 ? KEY : key[0];
  const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
  jest.spyOn(globalThis, 'fetch').mockImplementation(fetchMock as never);
  const gateway = new StripeCheckoutGateway({ stripeSecretKey } as Config);
  return { fetchMock, gateway };
};

afterEach(() => jest.restoreAllMocks());

describe('StripeCheckoutGateway.isEnabled', () => {
  it('only with a test key', () => {
    expect(setup().gateway.isEnabled).toBe(true);
    expect(setup(undefined).gateway.isEnabled).toBe(false);
    expect(setup('sk_live_51AbCdEfGhIj').gateway.isEnabled).toBe(false);
  });
});

describe('StripeCheckoutGateway.createSession', () => {
  it('opens a one-time payment in Kč for the payment’s amount, with the app’s return addresses', async () => {
    const { fetchMock, gateway } = setup();
    fetchMock.mockResolvedValue(answer(stripeSession));

    const { session, url } = await gateway.createSession(checkout);

    expect(url).toBe('https://checkout.stripe.com/c/pay/cs_test_1');
    expect(session.id).toBe('cs_test_1');
    const [address, init] = fetchMock.mock.calls[0]!;
    expect(address).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      Authorization: `Bearer ${KEY}`,
      'Idempotency-Key': 'checkout-pay1',
    });
    expect(
      Object.fromEntries(new URLSearchParams(init.body as string)),
    ).toEqual({
      mode: 'payment',
      locale: 'cs',
      success_url: checkout.successUrl,
      cancel_url: checkout.cancelUrl,
      client_reference_id: 'pay1',
      'metadata[product]': 'plus',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'czk',
      'line_items[0][price_data][unit_amount]': '9900',
      'line_items[0][price_data][product_data][name]': 'HobbyHub Plus na měsíc',
    });
  });

  it('sends Stripe nothing about the person', async () => {
    const { fetchMock, gateway } = setup();
    fetchMock.mockResolvedValue(answer(stripeSession));

    await gateway.createSession(checkout);

    const body = fetchMock.mock.calls[0]![1].body as string;
    expect(body).not.toMatch(/email|customer|name%5D=.*%40|userId/i);
  });

  it.each([
    [
      'Stripe refuses',
      (): Promise<Response> => Promise.resolve(answer({ error: {} }, 401)),
    ],
    [
      'Stripe is down',
      (): Promise<Response> => Promise.resolve(answer({}, 503)),
    ],
    [
      'the network fails',
      (): Promise<Response> => Promise.reject(new TypeError('fetch failed')),
    ],
    [
      'it times out',
      (): Promise<Response> =>
        Promise.reject(new DOMException('', 'TimeoutError')),
    ],
    [
      'the response is JSON null',
      (): Promise<Response> => Promise.resolve(answer(null)),
    ],
    [
      'the answer has no session',
      (): Promise<Response> =>
        Promise.resolve(answer({ url: stripeSession.url })),
    ],
    [
      'the address isn’t Stripe’s page',
      (): Promise<Response> =>
        Promise.resolve(
          answer({ ...stripeSession, url: 'https://evil.example/pay' }),
        ),
    ],
  ])(
    'unavailable when %s, without the key in the error',
    async (_, respond) => {
      const { fetchMock, gateway } = setup();
      fetchMock.mockImplementation(respond);

      const failure = await gateway
        .createSession(checkout)
        .catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(StripeUnavailableError);
      expect(String((failure as Error).message)).not.toContain(KEY);
    },
  );

  it('never calls Stripe with a live key', async () => {
    const { fetchMock, gateway } = setup('sk_live_51AbCdEfGhIj');

    await expect(gateway.createSession(checkout)).rejects.toBeInstanceOf(
      StripeUnavailableError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('StripeCheckoutGateway.retrieveSession', () => {
  it('reads the session back from Stripe', async () => {
    const { fetchMock, gateway } = setup();
    fetchMock.mockResolvedValue(
      answer({ ...stripeSession, status: 'complete', payment_status: 'paid' }),
    );

    await expect(gateway.retrieveSession('cs_test_1')).resolves.toEqual({
      id: 'cs_test_1',
      livemode: false,
      mode: 'payment',
      status: 'complete',
      payment_status: 'paid',
      currency: 'czk',
      amount_total: 9900,
      client_reference_id: 'pay1',
      metadata: { product: 'plus' },
    });
    const [address, init] = fetchMock.mock.calls[0]!;
    expect(address).toBe(
      'https://api.stripe.com/v1/checkout/sessions/cs_test_1',
    );
    expect(init.method).toBe('GET');
  });

  it('unavailable when Stripe doesn’t answer', async () => {
    const { fetchMock, gateway } = setup();
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(gateway.retrieveSession('cs_test_1')).rejects.toBeInstanceOf(
      StripeUnavailableError,
    );
  });
});
