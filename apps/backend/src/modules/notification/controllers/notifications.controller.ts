import { NotificationCenterService } from '@/modules/notification/services/notification-center.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AuthenticatedUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import { WriteThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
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
import {
  EmailPreferencesResponseDto,
  UpdateEmailPreferencesDto,
} from './dto/email-preferences.dto';
import {
  ListNotificationsQueryDto,
  MarkAllReadResponseDto,
  MarkReadDto,
  NotificationListResponseDto,
  UnreadCountResponseDto,
} from './dto/notification.dto';

/**
 * The centre of upozornění (#86, B-044). Always the session's user's own:
 * nobody reads or marks anyone else's, the queries are scoped to them.
 */
@ApiTags('notifications')
@Controller('notifications')
@ApiCookieAuth()
@UseGuards(AuthenticatedUserGuard)
export class NotificationsController {
  constructor(private readonly centre: NotificationCenterService) {}

  @Get()
  // the app has no global pipe: without this the query would check nothing
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  @ApiOperation({
    summary:
      'My upozornění, newest first, and how many are unread (#86); `before` pages back through the history (#596)',
  })
  @ApiResponse({ status: 200, type: NotificationListResponseDto })
  @ApiResponse({ status: 400, description: 'A malformed `before`' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  list(
    @User() user: Identity,
    @Query() query: ListNotificationsQueryDto,
  ): Promise<NotificationListResponseDto> {
    return this.centre.list(user.id, query.before);
  }

  @Get('unread-count')
  @ApiOperation({
    summary:
      'The bell: how many unread upozornění still wait for me, and how many are unread at all (#596)',
  })
  @ApiResponse({ status: 200, type: UnreadCountResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  async unreadCount(@User() user: Identity): Promise<UnreadCountResponseDto> {
    const { waitingUnread, unread } = await this.centre.bellCounts(user.id);
    return { count: waitingUnread, unread };
  }

  @Get('email-preferences')
  @ApiOperation({
    summary:
      'My e-mail settings (PO-13): one switch per group, all on by default',
  })
  @ApiResponse({ status: 200, type: EmailPreferencesResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  emailPreferences(
    @User() user: Identity,
  ): Promise<EmailPreferencesResponseDto> {
    return this.centre.emailPreferences(user.id);
  }

  @Patch('email-preferences')
  @UseGuards(WriteThrottlerGuard)
  // the app has no global pipe: without this the DTO would check nothing
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  @ApiOperation({
    summary:
      'Switch groups of e-mails on or off (PO-13); the upozornění in the centre always stay',
  })
  @ApiResponse({ status: 200, type: EmailPreferencesResponseDto })
  @ApiResponse({ status: 400, description: 'A switch is not true or false' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  updateEmailPreferences(
    @User() user: Identity,
    @Body() body: UpdateEmailPreferencesDto,
  ): Promise<EmailPreferencesResponseDto> {
    return this.centre.updateEmailPreferences(user.id, body);
  }

  @Post('read-all')
  @UseGuards(WriteThrottlerGuard)
  @HttpCode(200)
  @ApiOperation({ summary: 'Označit vše jako přečtené' })
  @ApiResponse({ status: 200, type: MarkAllReadResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  async markAllRead(@User() user: Identity): Promise<MarkAllReadResponseDto> {
    return { marked: await this.centre.markAllRead(user.id) };
  }

  @Post('read')
  @UseGuards(WriteThrottlerGuard)
  // the app has no global pipe: without this the DTO would check nothing
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Mark a row as read (opening it), all that is in it; one already read stays as it was',
  })
  @ApiResponse({ status: 204, description: 'Read' })
  @ApiResponse({ status: 400, description: 'No ids, or malformed' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 404,
    description: 'NOTIFICATION_NOT_FOUND: none of them is mine',
  })
  markRead(
    @User() user: Identity,
    @Body() { ids }: MarkReadDto,
  ): Promise<void> {
    return this.centre.markRead(user.id, ids);
  }
}
