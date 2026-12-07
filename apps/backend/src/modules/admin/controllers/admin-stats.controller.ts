import {
  AdminStats,
  AdminStatsService,
} from '@/modules/admin/services/admin-stats.service';
import { AdminGuard } from '@/shared/auth/guards/admin.guard';
import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

/** „Statistiky“ in the superadmin's Správa (#353, Figma S-03). Behind `AdminGuard`. */
@ApiTags('admin')
@ApiCookieAuth()
@ApiResponse({ status: 401, description: 'Not signed in' })
@ApiResponse({ status: 403, description: 'NOT_ADMIN: not the superadmin' })
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminStatsController {
  constructor(private readonly stats: AdminStatsService) {}

  @Get('stats')
  @ApiOperation({
    summary:
      'Statistiky: open reports, events this week (Mon–Sun, Prague) and last week, events and users new in 7 days, average hours to close a report and how many within 2 days (30 days), events created per week (8 weeks), top activities and cities (30 days), interventions in 30 days by type and reverted, and the last intervention as the history shows it',
  })
  get(): Promise<AdminStats> {
    return this.stats.stats();
  }
}
