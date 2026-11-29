import { dailyRequestLimit } from '@/modules/friendship/domain/request-limit';
import {
  simulateCardPayment,
  type CardInput,
  type CardRefusal,
} from '@/modules/premium/domain/card';
import {
  nextRefillAt,
  PAYMENT_TYPE_OF,
  planOf,
  PLUS_TOPPINGS_PER_MONTH,
  PRICES,
  productOf,
  type Plan,
  type Product,
} from '@/modules/premium/domain/plan';
import {
  TOPPING_DAYS,
  toppingBalance,
  toppingEndsAt,
  toppingRefusal,
  type ToppingBalance,
  type ToppingRefusal,
  type ToppingSource,
} from '@/modules/premium/domain/topping';
import {
  PremiumRepository,
  type PaymentRow,
} from '@/modules/premium/repositories/premium.repository';
import { Config } from '@/shared/config/config.service';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

export type PremiumStatus = {
  plan: Plan;
  plusValidUntil: Date | null;
  toppings: ToppingBalance & { refillsAt: Date | null };
};

export type PaymentView = {
  id: string;
  product: Product;
  amount: number;
  status: 'pending' | 'confirmed';
  eventId: string | null;
  createdAt: Date;
  confirmedAt: Date | null;
};

export type ToppingState = {
  refusal: ToppingRefusal | null;
  promotedUntil: Date | null;
  endsAtIfToppedNow: Date | null;
  toppings: PremiumStatus['toppings'];
  plan: Plan;
};

export type Topped = {
  promotedUntil: Date;
  source: ToppingSource;
  toppings: PremiumStatus['toppings'];
};

const eventNotFound = (): HttpException =>
  new NotFoundException({
    code: 'EVENT_NOT_FOUND',
    message: 'Akce neexistuje.',
  });

const paymentNotFound = (): HttpException =>
  new NotFoundException({
    code: 'PAYMENT_NOT_FOUND',
    message: 'Platba neexistuje.',
  });

/** Refusals of the topping, in Czech for the dialog (DESIGN.md › Copy: tykání). */
export const toppingRefused = (
  refusal: ToppingRefusal | 'NO_TOPPINGS',
): HttpException => {
  switch (refusal) {
    case 'NOT_ORGANIZER':
      return new ForbiddenException({
        code: refusal,
        message: 'Topovat může jen organizátor akce.',
      });
    case 'EVENT_NOT_PUBLISHED':
      return new ConflictException({
        code: refusal,
        message: 'Zrušenou akci topovat nejde.',
      });
    case 'EVENT_STARTED':
      return new ConflictException({
        code: refusal,
        message: 'Akce už začala, topovat ji nejde.',
      });
    case 'EVENT_NOT_PUBLIC':
      return new ConflictException({
        code: refusal,
        message:
          'Topovat jde jen veřejnou akci, jiné se v seznamech neukazují.',
      });
    case 'ALREADY_PROMOTED':
      return new ConflictException({
        code: refusal,
        message: 'Akce už je topovaná.',
      });
    case 'NO_TOPPINGS':
      return new HttpException(
        {
          code: refusal,
          message: 'Topování ti došlo. Pořiď si Plus, nebo jedno dokup.',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
  }
};

const CARD_MESSAGES: Record<CardRefusal, string> = {
  INVALID_CARD_NUMBER: 'Číslo karty není platné.',
  INVALID_EXPIRY: 'Platnost zadej jako MM/RR.',
  CARD_EXPIRED: 'Karta už neplatí.',
  INVALID_CVC: 'CVC má 3 nebo 4 číslice.',
  TEST_CARD_ONLY:
    'Platba je jen simulovaná: projde testovací karta 4242 4242 4242 4242.',
  CARD_DECLINED: 'Banka platbu zamítla. Zkus jinou kartu.',
};

/** A declined card is 402 as at a real gateway; a mistyped one 400 at its field. */
export const cardRefused = (refusal: CardRefusal): HttpException =>
  new HttpException(
    { code: refusal, message: CARD_MESSAGES[refusal] },
    refusal === 'CARD_DECLINED'
      ? HttpStatus.PAYMENT_REQUIRED
      : HttpStatus.BAD_REQUEST,
  );

const toView = (row: PaymentRow): PaymentView => ({
  id: row.id,
  product: productOf(row.type),
  amount: row.amount,
  // `rejected` is never written by the simulation (schema PaymentStatus)
  status: row.status === 'confirmed' ? 'confirmed' : 'pending',
  eventId: row.eventId,
  createdAt: row.createdAt,
  confirmedAt: row.confirmedAt,
});

/**
 * Tarify, the simulated payment and topping (#354, #69). The plan is read from the database
 * for every decision (never from the client), and everything is off with `PREMIUM_ENABLED`
 * false: the controllers answer 404 and everybody is on Free.
 */
@Injectable()
export class PremiumService {
  constructor(
    private readonly repository: PremiumRepository,
    private readonly config: Config,
  ) {}

  get isEnabled(): boolean {
    return this.config.premiumEnabled;
  }

  /** The prices and what the plans hold, for /tarify. */
  plans(): {
    prices: Record<Product, number>;
    plusToppingsPerMonth: number;
    toppingDays: number;
    friendRequestsPerDay: Record<Plan, number>;
  } {
    return {
      prices: PRICES,
      plusToppingsPerMonth: PLUS_TOPPINGS_PER_MONTH,
      toppingDays: TOPPING_DAYS,
      friendRequestsPerDay: {
        free: dailyRequestLimit('free'),
        plus: dailyRequestLimit('plus'),
      },
    };
  }

  /** The user's plan now: what raises the friend-request limit (#473). */
  async planOf(userId: string, now: Date = new Date()): Promise<Plan> {
    if (!this.isEnabled) return 'free';
    return planOf(
      await this.repository.plusValidUntil(userId),
      now,
      this.isEnabled,
    );
  }

  /** Můj profil: the plan, the toppings left and when they refill. */
  async status(userId: string, now: Date = new Date()): Promise<PremiumStatus> {
    const [plusValidUntil, counts] = await Promise.all([
      this.repository.plusValidUntil(userId),
      this.repository.toppingCounts(userId, now),
    ]);
    const plan = planOf(plusValidUntil, now, this.isEnabled);
    return {
      plan,
      // an ended Plus is no Plus: it isn't shown as „do 3. 11.“
      plusValidUntil: plan === 'plus' ? plusValidUntil : null,
      toppings: {
        ...toppingBalance({ plan, ...counts }),
        refillsAt: nextRefillAt(plan, plusValidUntil, now),
      },
    };
  }

  /**
   * A pending payment for a month of Plus or one topping, at the price set here (never sent by
   * the client). With `eventId` the app returns to that event's detail after paying; it has to
   * be the user's own event.
   */
  async createPayment(
    userId: string,
    input: { product: Product; eventId?: string },
  ): Promise<PaymentView> {
    let eventId: string | null = null;
    if (input.eventId) {
      const event = await this.repository.findToppingEvent(input.eventId);
      if (!event || event.organizerUserId !== userId) throw eventNotFound();
      eventId = input.eventId;
    }
    return toView(
      await this.repository.createPayment({
        userId,
        type: PAYMENT_TYPE_OF[input.product],
        amount: PRICES[input.product],
        eventId,
      }),
    );
  }

  async getPayment(userId: string, id: string): Promise<PaymentView> {
    const payment = await this.repository.findPayment(id, userId);
    if (!payment) throw paymentNotFound();
    return toView(payment);
  }

  /**
   * „Zaplatit“: the simulated card, then the payment confirmed once. Paying an already
   * confirmed payment again (a retry, a second tab) answers the same success and gives
   * nothing more — the card isn't even looked at.
   */
  async confirmPayment(
    userId: string,
    id: string,
    card: CardInput,
    now: Date = new Date(),
  ): Promise<{ payment: PaymentView; premium: PremiumStatus }> {
    const existing = await this.repository.findPayment(id, userId);
    if (!existing) throw paymentNotFound();
    if (existing.status !== 'confirmed') {
      const result = simulateCardPayment(card, now);
      if (!result.ok) throw cardRefused(result.refusal);
      const confirmed = await this.repository.confirmPayment(id, userId, now);
      if (confirmed === 'not-found') throw paymentNotFound();
    }
    const [payment, premium] = await Promise.all([
      this.getPayment(userId, id),
      this.status(userId, now),
    ]);
    return { payment, premium };
  }

  /** What the organizer's dialog shows before topping (#69). */
  async toppingState(
    userId: string,
    eventId: string,
    now: Date = new Date(),
  ): Promise<ToppingState> {
    const event = await this.repository.findToppingEvent(eventId);
    if (!event) throw eventNotFound();
    // only the organizer learns anything about the event's topping
    const refusal = toppingRefusal(event, userId, now);
    if (refusal === 'NOT_ORGANIZER') throw toppingRefused(refusal);
    const status = await this.status(userId, now);
    const isPromoted = refusal === 'ALREADY_PROMOTED';
    return {
      refusal,
      promotedUntil: isPromoted ? event.promotedUntil : null,
      endsAtIfToppedNow:
        refusal === null ? toppingEndsAt(now, event.startsAt) : null,
      toppings: status.toppings,
      plan: status.plan,
    };
  }

  /** „Potvrdit“ in the dialog: one topping spent, the event on top until it ends. */
  async topEvent(
    userId: string,
    eventId: string,
    now: Date = new Date(),
  ): Promise<Topped> {
    const result = await this.repository.topEvent(
      eventId,
      userId,
      now,
      this.isEnabled,
    );
    if (!result.ok) {
      if (result.refusal === 'NOT_FOUND') throw eventNotFound();
      throw toppingRefused(result.refusal);
    }
    const status = await this.status(userId, now);
    return {
      promotedUntil: result.endsAt,
      source: result.source,
      toppings: status.toppings,
    };
  }
}
