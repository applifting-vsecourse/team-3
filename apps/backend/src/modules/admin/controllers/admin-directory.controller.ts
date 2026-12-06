import type {
  EventFilter,
  GroupFilter,
  UserFilter,
} from '@/modules/admin/domain/directory';
import type {
  AdminEventDetail,
  AdminUserDetail,
  DirectoryEvent,
  DirectoryGroup,
  DirectoryPage,
  DirectorySummary,
  DirectoryUser,
} from '@/modules/admin/repositories/admin-directory.repository';
import { AdminDirectoryService } from '@/modules/admin/services/admin-directory.service';
import { AdminGuard } from '@/shared/auth/guards/admin.guard';
import {
  Controller,
  Get,
  Param,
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
import {
  AdminEventsQueryDto,
  AdminGroupsQueryDto,
  AdminUsersQueryDto,
} from './dto/directory.query.dto';

/**
 * „Akce a lidé“ in the superadmin's Správa (#353): every event, group and user with what needs
 * attention, and the panels' details. Read-only: the interventions keep their own endpoints
 * (`/admin/events/:id/hide`, `/admin/users/:id/block`). Behind `AdminGuard` like the rest of
 * `/admin`.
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
@Controller('admin')
export class AdminDirectoryController {
  constructor(private readonly directory: AdminDirectoryService) {}

  @Get('open-reports')
  @ApiOperation({
    summary:
      'How many reports wait: the badge by „Správa“ in the header, asked on every page, so one count only',
  })
  openReports(): Promise<{ openReports: number }> {
    return this.directory.openReports();
  }

  @Get('summary')
  @ApiOperation({
    summary:
      'How many events, groups and users „Akce a lidé“ lists (its switch)',
  })
  summary(): Promise<DirectorySummary> {
    return this.directory.summary();
  }

  @Get('events')
  @ApiOperation({
    summary:
      'Events but the deleted, 20 a page: reported first, then the nearest date (coming soonest first, then the past); with counts per filter',
  })
  events(
    @Query() query: AdminEventsQueryDto,
  ): Promise<DirectoryPage<DirectoryEvent, EventFilter>> {
    return this.directory.events(query);
  }

  @Get('events/:id')
  @ApiOperation({
    summary:
      'The event’s panel: the facts, the organizer, the open reports with their text and the history of interventions',
  })
  @ApiResponse({ status: 404, description: 'No such event' })
  event(@Param('id') id: string): Promise<AdminEventDetail> {
    return this.directory.event(id);
  }

  @Get('users')
  @ApiOperation({
    summary:
      'Users but deleted accounts, 20 a page: with an open report on them or what they run first, then the newest; with counts per filter',
  })
  users(
    @Query() query: AdminUsersQueryDto,
  ): Promise<DirectoryPage<DirectoryUser, UserFilter>> {
    return this.directory.users(query);
  }

  @Get('users/:id')
  @ApiOperation({
    summary:
      'The user’s panel: what they organize and run, the reports of the profile, how many they sent and the history',
  })
  @ApiResponse({ status: 404, description: 'No such user' })
  user(@Param('id') id: string): Promise<AdminUserDetail> {
    return this.directory.user(id);
  }

  @Get('groups')
  @ApiOperation({
    summary:
      'Groups, the inactive too, 20 a page: reported first, then by name; with counts per filter',
  })
  groups(
    @Query() query: AdminGroupsQueryDto,
  ): Promise<DirectoryPage<DirectoryGroup, GroupFilter>> {
    return this.directory.groups(query);
  }
}
