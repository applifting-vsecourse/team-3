import { PremiumService } from '@/modules/premium/services/premium.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AuthenticatedUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import { PublicReadThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PlacementsResponseDto } from './dto/placements.dto';
import { PlansResponseDto, PremiumStatusResponseDto } from './dto/premium.dto';
import { PremiumEnabledGuard } from './premium-enabled.guard';

/** Tarify (#354): what Free and Plus hold, public, for /tarify. */
@ApiTags('premium')
@Controller('plans')
@UseGuards(PremiumEnabledGuard)
export class PlansController {
  constructor(private readonly premium: PremiumService) {}

  @Get()
  @UseGuards(PublicReadThrottlerGuard)
  @ApiOperation({
    summary:
      'Tarify: the prices, what Plus holds and what everybody gets for free at the start (#354)',
  })
  @ApiResponse({ status: 200, type: PlansResponseDto })
  @ApiResponse({ status: 404, description: 'PREMIUM_ENABLED is off' })
  list(): PlansResponseDto {
    return this.premium.plans();
  }
}

/** The signed-in user's plan and toppings (#354), for Můj profil. */
@ApiTags('premium')
@Controller('premium')
@ApiCookieAuth()
@UseGuards(PremiumEnabledGuard)
export class PremiumController {
  constructor(private readonly premium: PremiumService) {}

  @Get('me')
  @UseGuards(AuthenticatedUserGuard)
  @ApiOperation({
    summary:
      'My plan, the toppings and promotions left (this month in Plus + free at the start + bought), when they refill, and the members-only events left without Plus (#354, #69)',
  })
  @ApiResponse({ status: 200, type: PremiumStatusResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 404, description: 'PREMIUM_ENABLED is off' })
  me(@User() user: Identity): Promise<PremiumStatusResponseDto> {
    return this.premium.status(user.id);
  }

  @Get('me/placements')
  @UseGuards(AuthenticatedUserGuard)
  @ApiOperation({
    summary:
      'My topped and promoted events: which one, how, from when and until when, how many people joined meanwhile',
  })
  @ApiResponse({ status: 200, type: PlacementsResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 404, description: 'PREMIUM_ENABLED is off' })
  placements(@User() user: Identity): Promise<PlacementsResponseDto> {
    return this.premium.placements(user.id);
  }
}
