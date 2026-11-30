import {
  PLANS,
  PLUS_TOPPINGS_PER_MONTH,
  PRICES,
  PRODUCTS,
  type Plan,
  type Product,
} from '@/modules/premium/domain/plan';
import {
  TOPPING_DAYS,
  TOPPING_REFUSALS,
} from '@/modules/premium/domain/topping';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

class PricesDto {
  @ApiProperty({ example: PRICES.plus, description: 'Kč a month' })
  plus!: number;

  @ApiProperty({ example: PRICES.topping, description: 'Kč for one topping' })
  topping!: number;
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

  @ApiProperty({ example: { free: 20, plus: 50 } })
  friendRequestsPerDay!: Record<Plan, number>;
}

class ToppingBalanceDto {
  @ApiProperty({ description: "Left of this month's toppings in Plus" })
  fromPlan!: number;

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
}

/** POST /api/payments */
export class CreatePaymentDto {
  @ApiProperty({
    enum: PRODUCTS,
    description: 'A month of Plus or one topping',
  })
  @IsIn(PRODUCTS, { message: 'Vyber Plus, nebo topování.' })
  product!: Product;

  @ApiPropertyOptional({
    description:
      "The organizer's event the payment came from: the app returns to its detail to finish the topping (#69)",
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

  @ApiProperty({ enum: ['pending', 'confirmed'] })
  status!: 'pending' | 'confirmed';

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

  @ApiProperty({ enum: ['plan', 'purchased'] })
  source!: 'plan' | 'purchased';

  @ApiProperty({ type: ToppingBalanceDto })
  toppings!: ToppingBalanceDto;
}
