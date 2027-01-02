/**
 * The test payment at Stripe Checkout, its rules without Stripe: which key may be used,
 * where the payer may be sent back to, and whether a session Stripe reports really pays the
 * payment it was opened for. Nothing here trusts the browser.
 */

/** Only a test-mode secret key: a live one is as good as none, no money is ever taken. */
export const isTestSecretKey = (key: string | undefined): key is string =>
  typeof key === 'string' && /^sk_test_[A-Za-z0-9]{8,}$/.test(key);

/** Stripe counts in the smallest unit: haléře. */
export const CHECKOUT_CURRENCY = 'czk';
export const toMinorUnits = (crowns: number): number => crowns * 100;

/** Where the payment was started, so a cancelled one returns there. */
export const CHECKOUT_ORIGINS = [
  'plans',
  'partners',
  'event',
  'topping',
  'promotion',
  'profile',
] as const;
export type CheckoutOrigin = (typeof CHECKOUT_ORIGINS)[number];

/** The app's own page of each origin; nothing else is ever a return address. */
const originPath = (origin: CheckoutOrigin, eventId: string | null): string => {
  switch (origin) {
    case 'partners':
      return '/partaci';
    case 'profile':
      return '/profil';
    case 'event':
    case 'topping':
    case 'promotion': {
      // without an event there is no detail to return to
      if (!eventId) return '/tarify';
      const detail = `/akce/${encodeURIComponent(eventId)}`;
      // the dialog the payment was started in opens again, on its own tab
      if (origin === 'topping') return `${detail}?topovat=1`;
      return origin === 'promotion' ? `${detail}?propagovat=1` : detail;
    }
    case 'plans':
      return '/tarify';
  }
};

/**
 * The two addresses Stripe sends the payer back to, both on the app's own frontend and built
 * here from an allow-list. They carry the payment's id and the origin and nothing else: no
 * secret, no personal data, and nothing that grants anything — the page asks the server.
 */
export const checkoutReturnUrls = (
  frontendUrl: string,
  payment: { id: string; eventId: string | null },
  origin: CheckoutOrigin,
): { successUrl: string; cancelUrl: string } => {
  const success = new URL('/zaplaceno', frontendUrl);
  success.searchParams.set('platba', payment.id);
  success.searchParams.set('odkud', origin);
  const cancel = new URL(originPath(origin, payment.eventId), frontendUrl);
  cancel.searchParams.set('platba', 'zrusena');
  return { successUrl: success.toString(), cancelUrl: cancel.toString() };
};

/** Stripe's hosted page, the only place the browser is sent to pay. */
export const isStripeCheckoutUrl = (url: unknown): url is string => {
  if (typeof url !== 'string') return false;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && hostname === 'checkout.stripe.com';
  } catch {
    return false;
  }
};

/** A Checkout Session as Stripe's API returns it, as much of it as the rules read. */
export type CheckoutSession = {
  id: string;
  mode: string | null;
  livemode: boolean;
  status: string | null;
  payment_status: string | null;
  currency: string | null;
  amount_total: number | null;
  client_reference_id: string | null;
  metadata: Record<string, string> | null;
};

/**
 * What a session says about our payment: `paid` once Stripe has the money (of a test card),
 * `open` while the payer is still there or the bank hasn't answered, `expired` when it was
 * given up, `mismatch` when it isn't the session of this payment — another one, another
 * amount or currency, a live one, another product. A mismatch never gives anything.
 */
export type SessionVerdict = 'paid' | 'open' | 'expired' | 'mismatch';

export const judgeSession = (
  session: CheckoutSession,
  payment: {
    id: string;
    amount: number;
    product: string;
    stripeSessionId: string | null;
  },
): SessionVerdict => {
  const isOurs =
    payment.stripeSessionId !== null &&
    session.id === payment.stripeSessionId &&
    session.client_reference_id === payment.id &&
    session.metadata?.product === payment.product &&
    session.mode === 'payment' &&
    session.livemode === false &&
    session.currency?.toLowerCase() === CHECKOUT_CURRENCY &&
    session.amount_total === toMinorUnits(payment.amount);
  if (!isOurs) return 'mismatch';
  if (session.status === 'complete' && session.payment_status === 'paid') {
    return 'paid';
  }
  return session.status === 'expired' ? 'expired' : 'open';
};
