import { RecapService } from '@/modules/recap/services/recap.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { RecapPeriodsResponseDto, RecapResponseDto } from './dto/recap.dto';

/** Měsíc v kostce. Whose it is comes from the session only: nobody sees anyone else's. */
@ApiTags('recaps')
@Controller('recaps')
@ApiCookieAuth()
@UseGuards(VerifiedUserGuard)
@ApiResponse({ status: 401, description: 'Not signed in' })
@ApiResponse({ status: 403, description: 'EMAIL_NOT_VERIFIED or USER_BLOCKED' })
export class RecapsController {
  constructor(private readonly recaps: RecapService) {}

  @Get()
  @ApiOperation({ summary: 'Which months and years I can open' })
  @ApiResponse({ status: 200, type: RecapPeriodsResponseDto })
  periods(@User() user: Identity): Promise<RecapPeriodsResponseDto> {
    return this.recaps.periods(user.id);
  }

  @Get(':period')
  @ApiOperation({ summary: 'Měsíc v kostce, or Rok v kostce with Plus' })
  @ApiParam({ name: 'period', example: '2026-11' })
  @ApiResponse({ status: 200, type: RecapResponseDto })
  @ApiResponse({ status: 402, description: 'PLUS_REQUIRED: a year' })
  @ApiResponse({
    status: 404,
    description:
      'RECAP_NOT_FOUND: not a period, not over yet, or before I signed up',
  })
  recap(
    @Param('period') period: string,
    @User() user: Identity,
  ): Promise<RecapResponseDto> {
    return this.recaps.recap(user.id, period);
  }
}
