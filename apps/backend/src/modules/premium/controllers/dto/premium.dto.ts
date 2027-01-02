import {
  CHECKOUT_ORIGINS,
  type CheckoutOrigin,
} from '@/modules/premium/domain/checkout';
import {
  PLANS,
  PLUS_TOPPINGS_PER_MONTH,
  PRICES,
  PRODUCTS,
  type Plan,
  type Product,
} from '@/modules/premium/domain/plan';
import {
  PLUS_PROMOTIONS_PER_MONTH,
  PROMOTION_AUDIENCE_CAP,
  PROMOTION_DAYS,
  PROMOTION_RADIUS_KM,
  PROMOTION_REFUSALS,
} from '@/modules/premium/domain/promotion';
import {
  STARTER_MEMBERS_ONLY_EVENTS,
  STARTER_PROMOTIONS,
  STARTER_TOPPINGS,
} from '@/modules/premium/domain/starter';
import {
  TOPPING_DAYS,
  TOPPING_REFUSALS,
  TOPPING_SOURCES,
  type ToppingSource,
} from '@/modules/premium/domain/topping';
import {
  SETTLE_STATES,
  type SettleState,
} from '@/modules/premium/services/checkout.service';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

class PricesDto {
  @ApiProperty({ example: PRICES.plus, description: 'Kč a month' })
  plus!: number;

  @ApiProperty({
    example: PRICES.plus_year,
    description: 'Kč a year of Plus: 12 calendar months',
  })
  plus_year!: number;

  @ApiProperty({ example: PRICES.topping, description: 'Kč for one topping' })
  topping!: number;

  @ApiProperty({
    example: PRICES.promotion,
    description: 'Kč for one promotion of an event (#104)',
  })
  promotion!: number;
}

/** GET /api/plans: what the plans cost and hold, for /tarify (public). */
export class PlansResponseDto {
  @ApiProperty({ type: PricesDto })
  prices!: PricesDto;

  @ApiProperty({ example: PLUS_TOPPINGS_PER_MONTH })
  plusToppingsPerMonth!: number;

  @ApiProperty({
    example: TOPPING_DAYS,
    description:
      'How long a topping lasts at most; it always ends at the start',
  })
  toppingDays!: number;

  @ApiProperty({ example: PLUS_PROMOTIONS_PER_MONTH })
  plusPromotionsPerMonth!: number;

  @ApiProperty({
    example: PROMOTION_DAYS,
    description:
      'How long a promotion lasts at most; it always ends at the start',
  })
  promotionDays!: number;

  @ApiProperty({
    example: PROMOTION_RADIUS_KM,
    description: 'The okolí: the home locality at most this far from the event',
  })
  promotionRadiusKm!: number;

  @ApiProperty({
    example: PROMOTION_AUDIENCE_CAP,
    description:
      'At most this many people get the upozornění, the nearest first',
  })
  promotionAudienceCap!: number;

  @ApiProperty({
    example: STARTER_TOPPINGS,
    description: 'Toppings every account gets once, for free',
  })
  starterToppings!: number;

  @ApiProperty({
    example: STARTER_PROMOTIONS,
    description: 'Promotions every account gets once, for free',
  })
  starterPromotions!: number;

  @ApiProperty({
    example: STARTER_MEMBERS_ONLY_EVENTS,
    description:
      "A group's members-only events an account may found without Plus, in total",
  })
  starterMembersOnlyEvents!: number;

  @ApiProperty({ example: { free: 20, plus: 50 } })
  friendRequestsPerDay!: Record<Plan, number>;
}

class ToppingBalanceDto {
  @ApiProperty({ description: "Left of this month's toppings in Plus" })
  fromPlan!: number;

  @ApiProperty({
    description: 'Left of the free ones every account gets once; never expire',
  })
  starter!: number;

  @ApiProperty({ description: 'Bought one at a time, not used; never expire' })
  purchased!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty({
    nullable: true,
    type: Date,
    description:
      "Prague midnight when the plan's toppings refill; null on Free or when Plus ends first",
  })
  refillsAt!: Date | null;
}

/** GET /api/premium/me: the plan and the toppings, for Můj profil and the dialog. */
export class PremiumStatusResponseDto {
  @ApiProperty({ enum: PLANS })
  plan!: Plan;

  @ApiProperty({ nullable: true, type: Date })
  plusValidUntil!: Date | null;

  @ApiProperty({ type: ToppingBalanceDto })
  toppings!: ToppingBalanceDto;

  @ApiProperty({
    type: ToppingBalanceDto,
    description:
      'Promotions (#104): 1 a month in Plus, starter and bought ones never expire',
  })
  promotions!: ToppingBalanceDto;

  @ApiProperty({
    description:
      'Members-only events left to found without Plus; unchanged while Plus runs',
  })
  starterMembersOnlyLeft!: number;
}

/** The dialog confirms a source, never a choice of which one to spend. */
export class SpendCreditDto {
  @ApiPropertyOptional({
    enum: TOPPING_SOURCES,
    description:
      'If the next credit is now from a different source, spend nothing and return 409.',
  })
  @ValidateIf((_body, value: unknown) => value !== undefined)
  @IsIn(TOPPING_SOURCES, { message: 'Neplatný zdroj topování nebo promování.' })
  expectedSource?: ToppingSource;
}

/** POST /api/payments */
export class CreatePaymentDto {
  @ApiProperty({
    enum: PRODUCTS,
    description:
      'A month of Plus, a year of Plus, one topping or one promotion (#104)',
  })
  @IsIn(PRODUCTS, { message: 'Vyber Plus, topování, nebo promování.' })
  product!: Product;

  @ApiPropertyOptional({
    description:
      "The organizer's event the payment came from: the app returns to its detail to finish the topping (#69) or the promotion (#104)",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  eventId?: string;
}

/**
 * POST /api/payments/:id/confirm: the simulated card. Checked and dropped, never stored or
 * logged (#354). The shapes are checked here, the card's rules in the domain (`card.ts`).
 */
export class ConfirmPaymentDto {
  @ApiProperty({ example: '4242 4242 4242 4242' })
  @IsString({ message: 'Zadej číslo karty.' })
  @Matches(/^[\d\s-]{12,23}$/, { message: 'Číslo karty není platné.' })
  cardNumber!: string;

  @ApiProperty({ example: '12/34', description: 'MM/RR' })
  @IsString({ message: 'Zadej platnost karty.' })
  @Matches(/^\s*\d{1,2}\s*\/\s*(\d{2}|\d{4})\s*$/, {
    message: 'Platnost zadej jako MM/RR.',
  })
  expiry!: string;

  @ApiProperty({ example: '123' })
  @IsString({ message: 'Zadej CVC.' })
  @Matches(/^\d{3,4}$/, { message: 'CVC má 3 nebo 4 číslice.' })
  cvc!: string;
}

export class PaymentResponseDto {
  @ApiProperty() id!: string;

  @ApiProperty({ enum: PRODUCTS })
  product!: Product;

  @ApiProperty({ description: 'Kč' })
  amount!: number;

  @ApiProperty({ enum: ['pending', 'confirmed', 'rejected'] })
  status!: 'pending' | 'confirmed' | 'rejected';

  @ApiProperty({ nullable: true, type: String })
  eventId!: string | null;

  @ApiProperty() createdAt!: Date;

  @ApiProperty({ nullable: true, type: Date })
  confirmedAt!: Date | null;
}

/** The confirmed payment and what the user has now. */
export class ConfirmedPaymentResponseDto {
  @ApiProperty({ type: PaymentResponseDto })
  payment!: PaymentResponseDto;

  @ApiProperty({ type: PremiumStatusResponseDto })
  premium!: PremiumStatusResponseDto;
}

/** GET /api/payments/gateway */
export class PaymentGatewayResponseDto {
  @ApiProperty({ enum: ['stripe', 'simulated'] })
  gateway!: 'stripe' | 'simulated';
}

/** POST /api/payments/checkout: what is bought and where from. */
export class StartCheckoutDto extends CreatePaymentDto {
  @ApiProperty({
    enum: CHECKOUT_ORIGINS,
    description:
      'Where the payment was started: a cancelled one returns there. The server builds the address itself',
  })
  @IsIn(CHECKOUT_ORIGINS, { message: 'Neznámé místo, odkud se platí.' })
  origin!: CheckoutOrigin;
}

/** The pending payment and where to pay it. */
export class StartedCheckoutResponseDto {
  @ApiProperty({ type: PaymentResponseDto })
  payment!: PaymentResponseDto;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Stripe Checkout (test mode) to send the browser to; null: no test key or Stripe didn’t answer, pay with the simulated card',
  })
  checkoutUrl!: string | null;
}

/** POST /api/payments/:id/settle: where the payment stands, as the server and Stripe know it. */
export class SettledPaymentResponseDto extends ConfirmedPaymentResponseDto {
  @ApiProperty({
    enum: SETTLE_STATES,
    description:
      'paid: confirmed; waiting: not confirmed by Stripe yet, ask again; cancelled: the session was given up; failed: the session isn’t this payment’s; unpaid: a simulated payment not paid yet',
  })
  state!: SettleState;
}

/** POST /api/payments/settle-pending */
export class SettledPendingResponseDto {
  @ApiProperty({
    example: 1,
    description: 'How many payments waiting at Stripe turned out paid',
  })
  paid!: number;
}

/** GET /api/events/:eventId/topping: what the organizer's dialog shows. */
export class ToppingStateResponseDto {
  @ApiProperty({
    enum: TOPPING_REFUSALS,
    nullable: true,
    description: 'Why it cannot be topped now; null = it can',
  })
  refusal!: (typeof TOPPING_REFUSALS)[number] | null;

  @ApiProperty({
    nullable: true,
    type: Date,
    description: 'Until when it is topped; null when it is not',
  })
  promotedUntil!: Date | null;

  @ApiProperty({
    nullable: true,
    type: Date,
    description:
      'When a topping started now would end: 3 days, at most the start',
  })
  endsAtIfToppedNow!: Date | null;

  @ApiProperty({ type: ToppingBalanceDto })
  toppings!: ToppingBalanceDto;

  @ApiProperty({ enum: PLANS })
  plan!: Plan;
}

/** POST /api/events/:eventId/topping */
export class ToppedResponseDto {
  @ApiProperty() promotedUntil!: Date;

  @ApiProperty({ enum: TOPPING_SOURCES })
  source!: ToppingSource;

  @ApiProperty({ type: ToppingBalanceDto })
  toppings!: ToppingBalanceDto;
}

/** GET /api/events/:eventId/promotion: what the organizer's dialog shows (#104). */
export class PromotionStateResponseDto {
  @ApiProperty({
    enum: PROMOTION_REFUSALS,
    nullable: true,
    description: 'Why it cannot be promoted now; null = it can',
  })
  refusal!: (typeof PROMOTION_REFUSALS)[number] | null;

  @ApiProperty({
    nullable: true,
    type: Date,
    description: 'Until when it is recommended; null when no promotion runs',
  })
  recommendedUntil!: Date | null;

  @ApiProperty({
    nullable: true,
    type: Date,
    description:
      'When a promotion started now would end: 3 days, at most the start',
  })
  endsAtIfPromotedNow!: Date | null;

  @ApiProperty({ type: ToppingBalanceDto })
  promotions!: ToppingBalanceDto;

  @ApiProperty({ enum: PLANS })
  plan!: Plan;
}

/** POST /api/events/:eventId/promotion */
export class PromotedResponseDto {
  @ApiProperty() recommendedUntil!: Date;

  @ApiProperty({ enum: TOPPING_SOURCES })
  source!: ToppingSource;

  @ApiProperty({ type: ToppingBalanceDto })
  promotions!: ToppingBalanceDto;
}
