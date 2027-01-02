import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import { BackgroundWork } from '@/core/shutdown/background-work';
import {
  dailyRequestLimit,
  deckRequestQuota,
} from '@/modules/friendship/domain/request-limit';
import { PromotionNotificationService } from '@/modules/notification/services/promotion-notification.service';
import {
  simulateCardPayment,
  type CardInput,
  type CardRefusal,
} from '@/modules/premium/domain/card';
import { composePaymentEmail } from '@/modules/premium/domain/payment-email';
import {
  placementsOf,
  type Placement,
} from '@/modules/premium/domain/placement';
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
  PLUS_PROMOTIONS_PER_MONTH,
  PROMOTION_AUDIENCE_CAP,
  PROMOTION_DAYS,
  PROMOTION_RADIUS_KM,
  promotionBalance,
  promotionEndsAt,
  promotionRefusal,
  type PromotionRefusal,
} from '@/modules/premium/domain/promotion';
import {
  STARTER_MEMBERS_ONLY_EVENTS,
  STARTER_PROMOTIONS,
  STARTER_TOPPINGS,
  starterMembersOnlyLeft,
} from '@/modules/premium/domain/starter';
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
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

export type PremiumStatus = {
  plan: Plan;
  plusValidUntil: Date | null;
  toppings: ToppingBalance & { refillsAt: Date | null };
  /** Promotions (#104): 1 a month in Plus, starter and bought ones never expire. */
  promotions: ToppingBalance & { refillsAt: Date | null };
  /** Members-only events left without Plus; the same number while Plus runs and after it. */
  starterMembersOnlyLeft: number;
};

export type PaymentView = {
  id: string;
  product: Product;
  amount: number;
  status: 'pending' | 'confirmed' | 'rejected';
  eventId: string | null;
  createdAt: Date;
  confirmedAt: Date | null;
};

/** Who pays: the session's user, the confirmation e-mail goes to their address. */
export type Payer = { id: string; email: string };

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

export type PromotionState = {
  refusal: PromotionRefusal | null;
  recommendedUntil: Date | null;
  endsAtIfPromotedNow: Date | null;
  promotions: PremiumStatus['promotions'];
  plan: Plan;
};

export type Promoted = {
  recommendedUntil: Date;
  source: ToppingSource;
  promotions: PremiumStatus['promotions'];
};

const eventNotFound = (): HttpException =>
  new NotFoundException({
    code: 'EVENT_NOT_FOUND',
    message: 'Akce neexistuje.',
  });

/** A payment sent to Stripe is paid there and confirmed by the server, never by the simulated card. */
const paymentAtStripe = (): HttpException =>
  new ConflictException({
    code: 'PAYMENT_AT_STRIPE',
    message: 'Tahle platba se platí na stránce Stripe. Začni ji prosím znovu.',
  });

const paymentNotFound = (): HttpException =>
  new NotFoundException({
    code: 'PAYMENT_NOT_FOUND',
    message: 'Platba neexistuje.',
  });

const creditSourceChanged = (): ConflictException =>
  new ConflictException({
    code: 'CREDIT_SOURCE_CHANGED',
    message:
      'Zůstatek se změnil. Nic se neodečetlo. Zkontroluj, co se použije, a potvrď znovu.',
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

/** Refusals of the promotion (#104), in Czech for the dialog. */
export const promotionRefused = (
  refusal: PromotionRefusal | 'NO_PROMOTIONS',
): HttpException => {
  switch (refusal) {
    case 'NOT_ORGANIZER':
      return new ForbiddenException({
        code: refusal,
        message: 'Promovat může jen organizátor akce.',
      });
    case 'EVENT_NOT_PUBLISHED':
      return new ConflictException({
        code: refusal,
        message: 'Zrušenou akci promovat nejde.',
      });
    case 'EVENT_STARTED':
      return new ConflictException({
        code: refusal,
        message: 'Akce už začala, promovat ji nejde.',
      });
    case 'EVENT_NOT_PUBLIC':
      return new ConflictException({
        code: refusal,
        message: 'Promovat jde jen veřejnou akci.',
      });
    case 'ALREADY_RECOMMENDED':
      return new ConflictException({
        code: refusal,
        message: 'Akce už je promovaná.',
      });
    case 'EVENT_FULL':
      return new ConflictException({
        code: refusal,
        message: 'Akce je plná, promovat ji nejde.',
      });
    case 'NO_PROMOTIONS':
      return new HttpException(
        {
          code: refusal,
          message: 'Promování ti došlo. Pořiď si Plus, nebo jedno dokup.',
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
  TEST_CARD_ONLY: 'Testovací platba: projde jen karta 4242 4242 4242 4242.',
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
  status: row.status,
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
  private readonly logger = new Logger(PremiumService.name);

  constructor(
    private readonly repository: PremiumRepository,
    private readonly config: Config,
    private readonly promotionNotifications: PromotionNotificationService,
    @Inject('EmailService') private readonly email: EmailService,
    private readonly background: BackgroundWork,
  ) {}

  get isEnabled(): boolean {
    return this.config.premiumEnabled;
  }

  /** The prices and what the plans hold, for /tarify. */
  plans(): {
    prices: Record<Product, number>;
    plusToppingsPerMonth: number;
    toppingDays: number;
    plusPromotionsPerMonth: number;
    promotionDays: number;
    promotionRadiusKm: number;
    promotionAudienceCap: number;
    starterToppings: number;
    starterPromotions: number;
    starterMembersOnlyEvents: number;
    friendRequestsPerDay: Record<Plan, number>;
  } {
    return {
      prices: PRICES,
      plusToppingsPerMonth: PLUS_TOPPINGS_PER_MONTH,
      toppingDays: TOPPING_DAYS,
      plusPromotionsPerMonth: PLUS_PROMOTIONS_PER_MONTH,
      promotionDays: PROMOTION_DAYS,
      promotionRadiusKm: PROMOTION_RADIUS_KM,
      promotionAudienceCap: PROMOTION_AUDIENCE_CAP,
      starterToppings: STARTER_TOPPINGS,
      starterPromotions: STARTER_PROMOTIONS,
      starterMembersOnlyEvents: STARTER_MEMBERS_ONLY_EVENTS,
      friendRequestsPerDay: {
        // /api/plans exists only with the paid plans on: Free's deck quota, Plus's spam limit
        free: deckRequestQuota('free', true) ?? dailyRequestLimit('free'),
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
    const [plusValidUntil, counts, promotionCounts, membersOnlyUsed] =
      await Promise.all([
        this.repository.plusValidUntil(userId),
        this.repository.toppingCounts(userId, now),
        this.repository.promotionCounts(userId, now),
        this.repository.starterMembersOnlyUsed(userId),
      ]);
    const plan = planOf(plusValidUntil, now, this.isEnabled);
    const refillsAt = nextRefillAt(plan, plusValidUntil, now);
    return {
      plan,
      // an ended Plus is no Plus: it isn't shown as „do 3. 11.“
      plusValidUntil: plan === 'plus' ? plusValidUntil : null,
      toppings: { ...toppingBalance({ plan, ...counts }), refillsAt },
      promotions: {
        ...promotionBalance({ plan, ...promotionCounts }),
        refillsAt,
      },
      starterMembersOnlyLeft: starterMembersOnlyLeft(membersOnlyUsed),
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
      // the event the dialog's payment came from, a topping's or a promotion's alike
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
   * nothing more — the card isn't even looked at, and no second e-mail goes out.
   */
  async confirmPayment(
    payer: Payer,
    id: string,
    card: CardInput,
    now: Date = new Date(),
  ): Promise<{ payment: PaymentView; premium: PremiumStatus }> {
    const existing = await this.repository.findPayment(id, payer.id);
    if (!existing) throw paymentNotFound();
    if (existing.status === 'confirmed')
      return this.paidView(payer.id, id, now);
    if (existing.stripeSessionId !== null) throw paymentAtStripe();
    const result = simulateCardPayment(card, now);
    if (!result.ok) throw cardRefused(result.refusal);
    return this.settlePaid(payer, id, null, now);
  }

  /**
   * Confirms a payment that is paid for — by the simulated card (`stripeSessionId` null) or, as
   * Stripe itself said, by its Checkout session — once, and sends „Platba proběhla“ once.
   * The caller has checked the payment; this only writes what follows from it.
   */
  async settlePaid(
    payer: Payer,
    id: string,
    stripeSessionId: string | null,
    now: Date = new Date(),
  ): Promise<{ payment: PaymentView; premium: PremiumStatus }> {
    const confirmed = await this.repository.confirmPayment(
      id,
      payer.id,
      now,
      stripeSessionId,
    );
    if (confirmed === 'not-found') throw paymentNotFound();
    const paid = await this.paidView(payer.id, id, now);
    // only the request that moved it from pending: a concurrent retry gets 'already-confirmed'.
    // After the transaction committed; the payment stands whatever the e-mail does
    if (confirmed === 'confirmed') {
      this.background.run(() =>
        this.sendPaymentEmail(
          payer,
          paid.payment,
          paid.premium,
          stripeSessionId !== null,
        ),
      );
    }
    return paid;
  }

  /** The payment and what its payer has now. */
  async paidView(
    userId: string,
    id: string,
    now: Date = new Date(),
  ): Promise<{ payment: PaymentView; premium: PremiumStatus }> {
    const [payment, premium] = await Promise.all([
      this.getPayment(userId, id),
      this.status(userId, now),
    ]);
    return { payment, premium };
  }

  /**
   * „Platba proběhla“ (#354): what was bought, the amount and, for Plus, until when it lasts.
   * Never the card (the service never had more than the payment). A failure only logs a
   * warning with the payment's id, never the address.
   */
  private async sendPaymentEmail(
    payer: Payer,
    payment: PaymentView,
    premium: PremiumStatus,
    isAtStripe: boolean,
  ): Promise<void> {
    try {
      const isPlus =
        payment.product === 'plus' || payment.product === 'plus_year';
      const message = composePaymentEmail({
        product: payment.product,
        amount: payment.amount,
        confirmedAt: payment.confirmedAt ?? payment.createdAt,
        plusValidUntil: isPlus ? premium.plusValidUntil : null,
        profileUrl: new URL('/profil', this.config.frontendUrl).toString(),
        isAtStripe,
      });
      const html = await renderEmail(EventNotificationEmail, message.email);
      await this.email.sendEmail(payer.email, message.subject, html);
    } catch (error) {
      this.logger.warn(
        `Potvrzení platby ${payment.id} se nepodařilo poslat e-mailem: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }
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
    expectedSource?: ToppingSource,
    now: Date = new Date(),
  ): Promise<Topped> {
    const result = await this.repository.topEvent(
      eventId,
      userId,
      now,
      this.isEnabled,
      expectedSource,
    );
    if (!result.ok) {
      if (result.refusal === 'NOT_FOUND') throw eventNotFound();
      if (result.refusal === 'CREDIT_SOURCE_CHANGED')
        throw creditSourceChanged();
      throw toppingRefused(result.refusal);
    }
    const status = await this.status(userId, now);
    return {
      promotedUntil: result.endsAt,
      source: result.source,
      toppings: status.toppings,
    };
  }

  /** What the organizer's dialog shows before promoting (#104). */
  async promotionState(
    userId: string,
    eventId: string,
    now: Date = new Date(),
  ): Promise<PromotionState> {
    const event = await this.repository.findPromotionEvent(eventId, now);
    if (!event) throw eventNotFound();
    const refusal = promotionRefusal(
      event,
      event.recommendedUntil !== null,
      userId,
      now,
    );
    // only the organizer learns anything about the event's promotion
    if (refusal === 'NOT_ORGANIZER') throw promotionRefused(refusal);
    const status = await this.status(userId, now);
    return {
      refusal,
      recommendedUntil:
        refusal === 'ALREADY_RECOMMENDED' ? event.recommendedUntil : null,
      endsAtIfPromotedNow:
        refusal === null ? promotionEndsAt(now, event.startsAt) : null,
      promotions: status.promotions,
      plan: status.plan,
    };
  }

  /**
   * „Promovat“ in the dialog: one promotion spent, the event recommended until it ends. The
   * people it fits hear of it from the scheduler, started right after this answer, never in it.
   */
  async promoteEvent(
    userId: string,
    eventId: string,
    expectedSource?: ToppingSource,
    now: Date = new Date(),
  ): Promise<Promoted> {
    const result = await this.repository.promoteEvent(
      eventId,
      userId,
      now,
      this.isEnabled,
      expectedSource,
    );
    if (!result.ok) {
      if (result.refusal === 'NOT_FOUND') throw eventNotFound();
      if (result.refusal === 'CREDIT_SOURCE_CHANGED')
        throw creditSourceChanged();
      throw promotionRefused(result.refusal);
    }
    this.promotionNotifications.schedule();
    const status = await this.status(userId, now);
    return {
      recommendedUntil: result.endsAt,
      source: result.source,
      promotions: status.promotions,
    };
  }

  /**
   * The overview of my topped and promoted events: what is over on an event still short of
   * people first, then the newest first.
   */
  async placements(
    userId: string,
    now: Date = new Date(),
  ): Promise<{ hasOwnEvent: boolean; placements: Placement[] }> {
    const { hasOwnEvent, ...rows } =
      await this.repository.findPlacements(userId);
    return { hasOwnEvent, placements: placementsOf(rows, userId, now) };
  }
}
