import { OpenReportsQueue } from '@/modules/admin/repositories/report-moderation.repository';
import { ReportModerationService } from '@/modules/admin/services/report-moderation.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AdminGuard } from '@/shared/auth/guards/admin.guard';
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

/**
 * The superadmin's queue of reports (#542, B-062), behind `AdminGuard` like the rest of
 * `/admin`: 401 without a session, 403 `NOT_ADMIN` for anyone else. The only place the reporter
 * is named.
 */
@ApiTags('admin')
@ApiCookieAuth()
@ApiResponse({ status: 401, description: 'Not signed in' })
@ApiResponse({ status: 403, description: 'NOT_ADMIN: not the superadmin' })
@UseGuards(AdminGuard)
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reports: ReportModerationService) {}

  @Get()
  @ApiOperation({
    summary:
      'Open reports of events, users, groups and ratings, oldest first (at most 100), with what became of the target, ' +
      'a rating’s text, author and rated participant and, in `reported`, its text as it was when reported (#67), the reason, the note and the reporter; openCount counts all open ones',
  })
  list(): Promise<OpenReportsQueue> {
    return this.reports.listOpen();
  }

  @Post(':id/resolve')
  @UseGuards(WriteThrottlerGuard)
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Mark the report resolved (who and when); the reporter may report the same target again',
  })
  @ApiResponse({ status: 204, description: 'Resolved' })
  @ApiResponse({ status: 404, description: 'No such report' })
  @ApiResponse({ status: 409, description: 'REPORT_NOT_OPEN' })
  async resolve(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.reports.resolve(id, user.id);
  }
}
