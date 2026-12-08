import { ReportService } from '@/modules/report/services/report.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import { ReportThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Body,
  Controller,
  HttpCode,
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
import { CreateReportDto } from './dto/create-report.dto';
import { ReportResultDto } from './dto/report-result.dto';

@ApiTags('reports')
@Controller('reports')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class ReportsController {
  constructor(private readonly reportService: ReportService) {}

  @Post()
  @UseGuards(VerifiedUserGuard, ReportThrottlerGuard)
  @ApiCookieAuth()
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Report an event, a user, a group or a rating (with or without a comment) to the superadmin (#542, #67): a reason and an optional note',
    description:
      'One open report per reporter and target: a second one while the first is open writes nothing and answers ' +
      '`hasOpenReport: true` (#67), so the dialog can say the superadmin is on it. ' +
      'A reported rating is kept as it was (`targetSnapshot`): its author may edit it for 14 days. ' +
      'The reported never learns who it was; the reporter is only in the admin API.',
  })
  @ApiResponse({
    status: 200,
    type: ReportResultDto,
    description: 'Received, or already reported by this user and still open',
  })
  @ApiResponse({
    status: 400,
    description: 'Unknown target type or reason, note over 500 characters',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'EMAIL_NOT_VERIFIED, AGE_CONFIRMATION_REQUIRED or USER_BLOCKED',
  })
  @ApiResponse({
    status: 404,
    description:
      'Unknown, hidden or deleted event, or a members-only one outside its group; unknown, blocked or deleted user; unknown group; ' +
      'a rating that is deleted or the reporter does not see (rating: its organizer and the group admins; participant_rating: ' +
      'the rated participant, and anyone when the event is public and the profile is there)',
  })
  @ApiResponse({
    status: 409,
    description:
      'OWN_EVENT (the organizer or an admin of its group), CANNOT_REPORT_SELF, OWN_GROUP (its admin), ' +
      'OWN_RATING (its author), GROUP_INACTIVE',
  })
  async create(
    @Body() body: CreateReportDto,
    @User() user: Identity,
  ): Promise<ReportResultDto> {
    const outcome = await this.reportService.report(user.id, {
      targetType: body.targetType,
      targetId: body.targetId,
      reason: body.reason,
      note: body.note ?? null,
    });
    return { hasOpenReport: outcome === 'duplicate' };
  }
}
