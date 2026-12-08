import { PRICES } from '@/modules/premium/domain/plan';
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
  PaymentResponseDto,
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
  constructor(private readonly premium: PremiumService) {}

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
  confirm(
    @Param('id') id: string,
    @Body() card: ConfirmPaymentDto,
    @User() user: Identity,
  ): Promise<ConfirmedPaymentResponseDto> {
    return this.premium.confirmPayment(user, id, card);
  }
}
