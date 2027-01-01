import { PRICES } from '@/modules/premium/domain/plan';
import { CheckoutService } from '@/modules/premium/services/checkout.service';
import { PremiumService } from '@/modules/premium/services/premium.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AuthenticatedUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import { WriteThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  ConfirmedPaymentResponseDto,
  ConfirmPaymentDto,
  CreatePaymentDto,
  PaymentGatewayResponseDto,
  PaymentResponseDto,
  SettledPaymentResponseDto,
  SettledPendingResponseDto,
  StartCheckoutDto,
  StartedCheckoutResponseDto,
} from './dto/premium.dto';
import { PremiumEnabledGuard } from './premium-enabled.guard';

/**
 * The simulated payment (#354): create a pending payment for a month or a year of Plus, one
 * topping or one promotion, then pay it with a test card. No gateway, no money; the card is
 * never stored.
 */
@ApiTags('premium')
@Controller('payments')
@ApiCookieAuth()
@UseGuards(PremiumEnabledGuard)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class PaymentsController {
  constructor(
    private readonly premium: PremiumService,
    private readonly checkout: CheckoutService,
  ) {}

  @Get('gateway')
  @UseGuards(AuthenticatedUserGuard)
  @ApiOperation({
    summary:
      'How a payment is paid right now: `stripe` (Stripe Checkout in test mode) or `simulated` (the card form in the app)',
  })
  @ApiResponse({ status: 200, type: PaymentGatewayResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  gateway(): PaymentGatewayResponseDto {
    return { gateway: this.checkout.gateway };
  }

  @Post('checkout')
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiOperation({
    summary:
      'Starts a test payment at Stripe Checkout: a pending payment with the server’s price and the address of Stripe’s page. Without a test key, or when Stripe doesn’t answer, `checkoutUrl` is null and the payment is paid with the simulated card. No money is taken',
  })
  @ApiResponse({ status: 201, type: StartedCheckoutResponseDto })
  @ApiResponse({ status: 400, description: 'Validation' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 404,
    description:
      'EVENT_NOT_FOUND: no such event of mine; or PREMIUM_ENABLED is off',
  })
  startCheckout(
    @Body() body: StartCheckoutDto,
    @User() user: Identity,
  ): Promise<StartedCheckoutResponseDto> {
    return this.checkout.start(user.id, body);
  }

  @Post('settle-pending')
  @HttpCode(200)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiOperation({
    summary:
      'Settles up to three of my pending Stripe payments, newest and least recently checked first (the window was closed before coming back), each exactly as :id/settle does. Says how many turned out paid. Without Stripe it asks nothing',
  })
  @ApiResponse({ status: 200, type: SettledPendingResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  settlePending(@User() user: Identity): Promise<SettledPendingResponseDto> {
    return this.checkout.settlePending(user);
  }

  @Post(':id/settle')
  @HttpCode(200)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiOperation({
    summary:
      'Where my payment stands, for „Zaplaceno“: asks Stripe about the session opened for it and confirms the payment once it is paid there. Idempotent: asking again gives nothing more. The address the browser came back on decides nothing',
  })
  @ApiResponse({ status: 200, type: SettledPaymentResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 404, description: 'PAYMENT_NOT_FOUND' })
  settle(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<SettledPaymentResponseDto> {
    return this.checkout.settle(user, id);
  }

  @Post()
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiOperation({
    summary: `A pending payment for a month of Plus (${PRICES.plus} Kč), a year of Plus (${PRICES.plus_year} Kč), one topping (${PRICES.topping} Kč) or one promotion (${PRICES.promotion} Kč, #104); the price is the server’s`,
  })
  @ApiResponse({ status: 201, type: PaymentResponseDto })
  @ApiResponse({ status: 400, description: 'Validation' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 404,
    description:
      'EVENT_NOT_FOUND: no such event of mine; or PREMIUM_ENABLED is off',
  })
  create(
    @Body() body: CreatePaymentDto,
    @User() user: Identity,
  ): Promise<PaymentResponseDto> {
    return this.premium.createPayment(user.id, body);
  }

  @Get(':id')
  @UseGuards(AuthenticatedUserGuard)
  @ApiOperation({
    summary: 'My payment, e.g. after reloading the payment page',
  })
  @ApiResponse({ status: 200, type: PaymentResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 404, description: 'PAYMENT_NOT_FOUND' })
  get(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<PaymentResponseDto> {
    return this.premium.getPayment(user.id, id);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiOperation({
    summary:
      'Pay with the simulated card: 4242 4242 4242 4242 passes, 4000 0000 0000 0002 is declined. Sends „Platba proběhla“ by e-mail once, after the payment is confirmed. Idempotent: a confirmed payment answers the same and gives nothing more (no second e-mail)',
  })
  @ApiResponse({ status: 200, type: ConfirmedPaymentResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'INVALID_CARD_NUMBER, INVALID_EXPIRY, CARD_EXPIRED, INVALID_CVC, TEST_CARD_ONLY (any real card), or validation',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 402, description: 'CARD_DECLINED' })
  @ApiResponse({ status: 404, description: 'PAYMENT_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description:
      'PAYMENT_AT_STRIPE: the payment was sent to Stripe, the simulated card can’t pay it',
  })
  confirm(
    @Param('id') id: string,
    @Body() card: ConfirmPaymentDto,
    @User() user: Identity,
  ): Promise<ConfirmedPaymentResponseDto> {
    return this.premium.confirmPayment(user, id, card);
  }
}
