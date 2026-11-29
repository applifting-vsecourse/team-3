import { ReportService } from '@/modules/report/services/report.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import { WriteThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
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
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Report an event or a user to the superadmin (#542): a reason and an optional note',
    description:
      'One open report per reporter and target: a second one while the first is open writes nothing and is 204 as well. ' +
      'The reported never learns who it was; the reporter is only in the admin API.',
  })
  @ApiResponse({ status: 204, description: 'Received' })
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
      'Unknown, hidden or deleted event, or a members-only one outside its group; unknown, blocked or deleted user',
  })
  @ApiResponse({
    status: 409,
    description: 'OWN_EVENT (the organizer) or CANNOT_REPORT_SELF',
  })
  async create(
    @Body() body: CreateReportDto,
    @User() user: Identity,
  ): Promise<void> {
    await this.reportService.report(user.id, {
      targetType: body.targetType,
      targetId: body.targetId,
      reason: body.reason,
      note: body.note ?? null,
    });
  }
}
