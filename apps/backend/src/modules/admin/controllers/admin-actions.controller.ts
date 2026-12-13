import type { HistoryPage } from '@/modules/admin/repositories/moderation-history.repository';
import { ModerationHistoryService } from '@/modules/admin/services/moderation-history.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AdminGuard } from '@/shared/auth/guards/admin.guard';
import { WriteThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  HistoryExportQueryDto,
  HistoryQueryDto,
} from './dto/moderation-history.dto';

/**
 * „Historie zásahů“ (#71, B-063): every intervention and dismissal, its CSV and „Vrátit“.
 * Behind `AdminGuard` like the rest of `/admin`.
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
@Controller('admin/actions')
export class AdminActionsController {
  constructor(private readonly history: ModerationHistoryService) {}

  @Get()
  @ApiOperation({
    summary:
      'The history, newest first, 20 a page: who, when, what, the target with its name, the reason, how many reports it closed, ' +
      'whether it holds or was reverted (by whom, when) and whether „Vrátit“ applies. What a block deactivated with it is part of the block',
  })
  list(@Query() query: HistoryQueryDto): Promise<HistoryPage> {
    return this.history.list(query);
  }

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="historie-zasahu.csv"')
  @Header('Cache-Control', 'private, no-store')
  @ApiProduces('text/csv')
  @ApiOperation({
    summary:
      'The history as CSV with the same filters (at most 5000 rows): semicolons and a BOM for Excel, times in Prague',
  })
  exportCsv(@Query() query: HistoryExportQueryDto): Promise<string> {
    return this.history.exportCsv(query);
  }

  @Post(':id/revert')
  @UseGuards(WriteThrottlerGuard)
  @HttpCode(204)
  @ApiOperation({
    summary:
      '„Vrátit“: unblocks the user (the events the block deactivated come back), publishes the event again or puts the rating back',
  })
  @ApiResponse({ status: 204, description: 'Reverted' })
  @ApiResponse({ status: 404, description: 'No such intervention' })
  @ApiResponse({
    status: 409,
    description:
      'ALREADY_REVERTED; NOT_REVERTIBLE (a dismissal, a deleted event, an event deactivated with a block); or the refusal of the unblock or unhide',
  })
  async revert(@Param('id') id: string, @User() user: Identity): Promise<void> {
    await this.history.revert(id, user.id);
  }
}
