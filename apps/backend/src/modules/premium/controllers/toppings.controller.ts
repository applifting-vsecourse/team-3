import { TOPPING_DAYS } from '@/modules/premium/domain/topping';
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
} from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  SpendCreditDto,
  ToppedResponseDto,
  ToppingStateResponseDto,
} from './dto/premium.dto';
import { PremiumEnabledGuard } from './premium-enabled.guard';

/** „Topovat akci“ (#69): only the organizer, from the event's detail. */
@ApiTags('premium')
@Controller('events/:eventId/topping')
@ApiCookieAuth()
@UseGuards(PremiumEnabledGuard)
export class ToppingsController {
  constructor(private readonly premium: PremiumService) {}

  @Get()
  @UseGuards(AuthenticatedUserGuard)
  @ApiOperation({
    summary:
      'What the dialog shows: whether it can be topped, until when it would be, the toppings left',
  })
  @ApiResponse({ status: 200, type: ToppingStateResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'NOT_ORGANIZER' })
  @ApiResponse({ status: 404, description: 'EVENT_NOT_FOUND' })
  state(
    @Param('eventId') eventId: string,
    @User() user: Identity,
  ): Promise<ToppingStateResponseDto> {
    return this.premium.toppingState(user.id, eventId);
  }

  @Post()
  @ApiBody({ type: SpendCreditDto, required: false })
  @ApiResponse({ status: 400, description: 'Invalid credit source' })
  @HttpCode(200)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiOperation({
    summary: `Top the event with one topping (the plan’s first, then the free ones): on top for ${TOPPING_DAYS} days, at most until it starts, in the lists with a place and on the home page of a locality`,
  })
  @ApiResponse({ status: 200, type: ToppedResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 402, description: 'NO_TOPPINGS: buy Plus or one' })
  @ApiResponse({ status: 403, description: 'NOT_ORGANIZER' })
  @ApiResponse({ status: 404, description: 'EVENT_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description:
      'EVENT_NOT_PUBLISHED, EVENT_STARTED, EVENT_NOT_PUBLIC, ALREADY_PROMOTED or CREDIT_SOURCE_CHANGED',
  })
  top(
    @Param('eventId') eventId: string,
    @User() user: Identity,
    @Body() body: SpendCreditDto = {},
  ): Promise<ToppedResponseDto> {
    return this.premium.topEvent(user.id, eventId, body.expectedSource);
  }
}
