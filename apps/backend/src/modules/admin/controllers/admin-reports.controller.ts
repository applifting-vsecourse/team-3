import type { ReportQueue } from '@/modules/admin/repositories/report-moderation.repository';
import { ReportModerationService } from '@/modules/admin/services/report-moderation.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AdminGuard } from '@/shared/auth/guards/admin.guard';
import { WriteThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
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
import { DismissReportsDto, ReportQueueQueryDto } from './dto/report-queue.dto';

/**
 * The superadmin's queue of reports (#542, B-062, #71), behind `AdminGuard` like the rest of
 * `/admin`: 401 without a session, 403 `NOT_ADMIN` for anyone else. The only place the reporter
 * is named.
 */
@ApiTags('admin')
@ApiCookieAuth()
@ApiResponse({ status: 401, description: 'Not signed in' })
@ApiResponse({ status: 403, description: 'NOT_ADMIN: not the superadmin' })
@UseGuards(AdminGuard)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reports: ReportModerationService) {}

  @Get()
  @ApiOperation({
    summary:
      'Reported targets of a status and type, 20 a page: each with all its reports of that status (reason, note, reporter, a rating as reported), ' +
      'what became of the target, its context, whom a block would hit, other open reports of that person and the last earlier intervention; ' +
      'with the count of reports per status and the open ones of every type',
  })
  list(@Query() query: ReportQueueQueryDto): Promise<ReportQueue> {
    return this.reports.list(query);
  }

  @Post('dismiss')
  @UseGuards(WriteThrottlerGuard)
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Dismiss: every open report of the targets becomes rejected, by whom, when and why when written (`note`, optional, its `resolutionNote`), and the history gets a row a target with the same reason (#71). The reporters may report the same target again',
  })
  @ApiResponse({
    status: 200,
    description:
      '`dismissed`: how many reports it closed, 0 when none was open',
  })
  dismiss(
    @Body() body: DismissReportsDto,
    @User() user: Identity,
  ): Promise<{ dismissed: number }> {
    return this.reports.dismiss(body.targets, body.note ?? null, user.id);
  }
}
