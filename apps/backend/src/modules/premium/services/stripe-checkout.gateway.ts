import {
  CHECKOUT_CURRENCY,
  isStripeCheckoutUrl,
  isTestSecretKey,
  toMinorUnits,
  type CheckoutSession,
} from '@/modules/premium/domain/checkout';
import { Config } from '@/shared/config/config.service';
import { Injectable } from '@nestjs/common';

const API = 'https://api.stripe.com/v1/checkout/sessions';
/** Stripe answers within a second or two; longer than this the payer waits for nothing. */
const TIMEOUT_MS = 8000;

/** Stripe didn't answer, refused, or answered something that can't be used. */
export class StripeUnavailableError extends Error {
  constructor(reason: string) {
    // the reason is a status or an error's name, never the key or what Stripe sent back
    super(`Stripe: ${reason}`);
    this.name = 'StripeUnavailableError';
  }
}

export type NewCheckout = {
  paymentId: string;
  product: string;
  /** What the payer reads on Stripe's page: „HobbyHub Plus na měsíc“. */
  productName: string;
  /** Kč, from the payment row. */
  amount: number;
  successUrl: string;
  cancelUrl: string;
};

const asSession = (body: unknown): CheckoutSession => {
  if (typeof body !== 'object' || body === null) {
    throw new StripeUnavailableError('unexpected answer');
  }
  const raw = body as Record<string, unknown>;
  if (typeof raw.id !== 'string' || typeof raw.livemode !== 'boolean') {
    throw new StripeUnavailableError('unexpected answer');
  }
  const text = (value: unknown): string | null =>
    typeof value === 'string' ? value : null;
  return {
    id: raw.id,
    livemode: raw.livemode,
    mode: text(raw.mode),
    status: text(raw.status),
    payment_status: text(raw.payment_status),
    currency: text(raw.currency),
    amount_total:
      typeof raw.amount_total === 'number' ? raw.amount_total : null,
    client_reference_id: text(raw.client_reference_id),
    metadata:
      typeof raw.metadata === 'object' && raw.metadata !== null
        ? (raw.metadata as Record<string, string>)
        : null,
  };
};

/**
 * Stripe Checkout in test mode, over its REST API: opening a session for a payment and
 * reading one back. One-time payments only (`mode=payment`). It sends Stripe the payment's id,
 * the product and the amount — no e-mail, no name, no user id. The key stays here.
 */
@Injectable()
export class StripeCheckoutGateway {
  constructor(private readonly config: Config) {}

  /** Whether a test key is set; without one the simulated payment is used. */
  get isEnabled(): boolean {
    return isTestSecretKey(this.config.stripeSecretKey);
  }

  /** Opens a session and returns it with the address of Stripe's page. */
  async createSession(
    checkout: NewCheckout,
  ): Promise<{ session: CheckoutSession; url: string }> {
    const form = new URLSearchParams({
      mode: 'payment',
      locale: 'cs',
      success_url: checkout.successUrl,
      cancel_url: checkout.cancelUrl,
      client_reference_id: checkout.paymentId,
      'metadata[product]': checkout.product,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': CHECKOUT_CURRENCY,
      'line_items[0][price_data][unit_amount]': String(
        toMinorUnits(checkout.amount),
      ),
      'line_items[0][price_data][product_data][name]': checkout.productName,
    });
    const body = await this.call(API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        // a repeated request for the same payment opens no second session
        'Idempotency-Key': `checkout-${checkout.paymentId}`,
      },
      body: form.toString(),
    });
    const session = asSession(body);
    const url = (body as { url?: unknown }).url;
    if (!isStripeCheckoutUrl(url)) {
      throw new StripeUnavailableError('unexpected address');
    }
    return { session, url };
  }

  /** The session as Stripe has it now. */
  async retrieveSession(sessionId: string): Promise<CheckoutSession> {
    return asSession(
      await this.call(`${API}/${encodeURIComponent(sessionId)}`, {
        method: 'GET',
      }),
    );
  }

  private async call(url: string, init: RequestInit): Promise<unknown> {
    const key = this.config.stripeSecretKey;
    if (!isTestSecretKey(key)) throw new StripeUnavailableError('no test key');
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new StripeUnavailableError(
        error instanceof Error ? error.name : 'network',
      );
    }
    if (!response.ok) {
      throw new StripeUnavailableError(`HTTP ${response.status}`);
    }
    try {
      return await response.json();
    } catch {
      throw new StripeUnavailableError('unreadable answer');
    }
  }
}
