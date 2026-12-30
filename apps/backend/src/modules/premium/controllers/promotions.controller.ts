import {
  PROMOTION_DAYS,
  PROMOTION_RADIUS_KM,
} from '@/modules/premium/domain/promotion';
import { PremiumService } from '@/modules/premium/services/premium.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AuthenticatedUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import { WriteThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  PromotedResponseDto,
  PromotionStateResponseDto,
} from './dto/premium.dto';
import { PremiumEnabledGuard } from './premium-enabled.guard';

/** „Promovat akci“ (#104): only the organizer, from the event's detail, beside topping. */
@ApiTags('premium')
@Controller('events/:eventId/promotion')
@ApiCookieAuth()
@UseGuards(PremiumEnabledGuard)
export class PromotionsController {
  constructor(private readonly premium: PremiumService) {}

  @Get()
  @UseGuards(AuthenticatedUserGuard)
  @ApiOperation({
    summary:
      'What the dialog shows: whether it can be promoted, until when it would be, the promotions left',
  })
  @ApiResponse({ status: 200, type: PromotionStateResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'NOT_ORGANIZER' })
  @ApiResponse({ status: 404, description: 'EVENT_NOT_FOUND' })
  state(
    @Param('eventId') eventId: string,
    @User() user: Identity,
  ): Promise<PromotionStateResponseDto> {
    return this.premium.promotionState(user.id, eventId);
  }

  @Post()
  @HttpCode(200)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiOperation({
    summary: `Promote the event with one promotion (the plan’s first, then the free ones): for ${PROMOTION_DAYS} days, at most until it starts, „Promováno“ on the home page of people with its activity in their interests living within ${PROMOTION_RADIUS_KM} km, who also get one upozornění (and an e-mail at most once a week) from the scheduler`,
  })
  @ApiResponse({ status: 200, type: PromotedResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 402, description: 'NO_PROMOTIONS: buy Plus or one' })
  @ApiResponse({ status: 403, description: 'NOT_ORGANIZER' })
  @ApiResponse({ status: 404, description: 'EVENT_NOT_FOUND' })
  @ApiResponse({
    status: 409,
    description:
      'EVENT_NOT_PUBLISHED, EVENT_STARTED, EVENT_NOT_PUBLIC, ALREADY_RECOMMENDED or EVENT_FULL',
  })
  promote(
    @Param('eventId') eventId: string,
    @User() user: Identity,
  ): Promise<PromotedResponseDto> {
    return this.premium.promoteEvent(user.id, eventId);
  }
}
