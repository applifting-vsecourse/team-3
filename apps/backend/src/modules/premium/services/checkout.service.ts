import {
  checkoutReturnUrls,
  judgeSession,
  type CheckoutOrigin,
  type SessionVerdict,
} from '@/modules/premium/domain/checkout';
import { PRODUCT_NAMES } from '@/modules/premium/domain/payment-email';
import { productOf, type Product } from '@/modules/premium/domain/plan';
import { PremiumRepository } from '@/modules/premium/repositories/premium.repository';
import { Config } from '@/shared/config/config.service';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  PremiumService,
  type Payer,
  type PaymentView,
  type PremiumStatus,
} from './premium.service';
import {
  StripeCheckoutGateway,
  StripeUnavailableError,
} from './stripe-checkout.gateway';

/**
 * Where a payment stands for „Zaplaceno“: `paid` — confirmed; `waiting` — at Stripe and not
 * confirmed yet, or Stripe didn't answer: ask again; `cancelled` — the session was given up;
 * `failed` — the session isn't this payment's, nothing is given; `unpaid` — a simulated payment
 * nobody has paid.
 */
export const SETTLE_STATES = [
  'paid',
  'waiting',
  'cancelled',
  'failed',
  'unpaid',
] as const;
export type SettleState = (typeof SETTLE_STATES)[number];

export type StartedCheckout = {
  payment: PaymentView;
  /** Stripe's page to pay on; null: pay with the simulated card. */
  checkoutUrl: string | null;
};

export type SettledPayment = {
  state: SettleState;
  payment: PaymentView;
  premium: PremiumStatus;
};

/** How many waiting payments one return asks Stripe about. */
const PENDING_LIMIT = 3;

/**
 * The test payment at Stripe Checkout. Starting: a pending payment with the server's
 * price, then a session at Stripe bound to it; without a test key, or when Stripe doesn't
 * answer, the same payment goes to the simulated card instead. Settling: only what Stripe
 * itself says about the bound session confirms the payment — never the address the payer came
 * back on. A payment bound to a session can't be paid by the simulation, and one that isn't
 * can't be paid by a session, so nothing is given twice or by a second way.
 */
@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly premium: PremiumService,
    private readonly repository: PremiumRepository,
    private readonly gateway_: StripeCheckoutGateway,
    private readonly config: Config,
  ) {}

  /** How „Zaplatit“ pays right now: at Stripe with a test key set, else the simulated card. */
  get gateway(): 'stripe' | 'simulated' {
    return this.gateway_.isEnabled ? 'stripe' : 'simulated';
  }

  async start(
    userId: string,
    input: { product: Product; eventId?: string; origin: CheckoutOrigin },
  ): Promise<StartedCheckout> {
    const payment = await this.premium.createPayment(userId, input);
    if (!this.gateway_.isEnabled) return { payment, checkoutUrl: null };
    try {
      const { session, url } = await this.gateway_.createSession({
        paymentId: payment.id,
        product: payment.product,
        productName: PRODUCT_NAMES[payment.product],
        amount: payment.amount,
        ...checkoutReturnUrls(this.config.frontendUrl, payment, input.origin),
      });
      // what Stripe opened must be what was asked for, before the payment is bound to it
      const verdict = judgeSession(session, {
        ...payment,
        stripeSessionId: session.id,
      });
      if (verdict !== 'open') {
        throw new StripeUnavailableError('unexpected session');
      }
      const isBound = await this.repository.attachStripeSession(
        payment.id,
        userId,
        session.id,
      );
      if (!isBound) throw new StripeUnavailableError('payment not bound');
      return { payment, checkoutUrl: url };
    } catch (error) {
      if (!(error instanceof StripeUnavailableError)) throw error;
      // the payer never got an address to pay on, so the simulated card is the only way left
      this.logger.warn(
        `Platba ${payment.id} jde přes simulaci: ${error.message}`,
      );
      return { payment, checkoutUrl: null };
    }
  }

  /**
   * The payer is back in the app after a payment whose return they never saw (the window
   * closed, the connection dropped): their payments still waiting at Stripe are
   * settled exactly as „Zaplaceno“ would. Nothing new decides here — the same check of the
   * session, the same single confirmation — and without Stripe nothing is asked at all.
   */
  async settlePending(
    payer: Payer,
    now: Date = new Date(),
  ): Promise<{ paid: number }> {
    if (!this.gateway_.isEnabled) return { paid: 0 };
    const waiting = await this.repository.findPaymentsAtStripe(
      payer.id,
      PENDING_LIMIT,
    );
    let paid = 0;
    const checked: string[] = [];
    for (const { id } of waiting) {
      const { state } = await this.settle(payer, id, now);
      if (state === 'paid') paid += 1;
      else if (state === 'waiting' || state === 'failed') checked.push(id);
    }
    if (checked.length)
      await this.repository.noteStripeChecks(payer.id, checked, now);
    return { paid };
  }

  async settle(
    payer: Payer,
    id: string,
    now: Date = new Date(),
  ): Promise<SettledPayment> {
    const row = await this.repository.findPayment(id, payer.id);
    if (!row) {
      throw new NotFoundException({
        code: 'PAYMENT_NOT_FOUND',
        message: 'Platba neexistuje.',
      });
    }
    const seen = async (state: SettleState): Promise<SettledPayment> => ({
      state,
      ...(await this.premium.paidView(payer.id, id, now)),
    });
    if (row.status === 'confirmed') return seen('paid');
    if (row.stripeSessionId === null) return seen('unpaid');
    if (row.status === 'rejected') return seen('cancelled');
    let verdict: SessionVerdict;
    try {
      verdict = judgeSession(
        await this.gateway_.retrieveSession(row.stripeSessionId),
        {
          id: row.id,
          amount: row.amount,
          product: productOf(row.type),
          stripeSessionId: row.stripeSessionId,
        },
      );
    } catch (error) {
      if (!(error instanceof StripeUnavailableError)) throw error;
      // unknown whether it is paid: wait, never the simulation for a payment sent to Stripe
      this.logger.warn(`Platbu ${id} se nepodařilo ověřit: ${error.message}`);
      return seen('waiting');
    }
    switch (verdict) {
      case 'paid':
        return {
          state: 'paid',
          ...(await this.premium.settlePaid(
            payer,
            id,
            row.stripeSessionId,
            now,
          )),
        };
      case 'open':
        return seen('waiting');
      case 'expired':
        await this.repository.expireStripePayment(
          payer.id,
          id,
          row.stripeSessionId,
        );
        return seen('cancelled');
      case 'mismatch':
        this.logger.warn(`Session platby ${id} neodpovídá platbě.`);
        return seen('failed');
    }
  }
}
