import { GroupModerationService } from '@/modules/admin/services/group-moderation.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AdminGuard } from '@/shared/auth/guards/admin.guard';
import { WriteThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Body,
  Controller,
  HttpCode,
  Param,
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
import { HideEventDto } from './dto/hide-event.dto';

/**
 * The superadmin's interventions on groups (#71, decided by the team 7. 12. beyond Adela's
 * design). Behind `AdminGuard` like the rest of `/admin`.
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
@Controller('admin/groups')
export class AdminGroupsController {
  constructor(private readonly moderation: GroupModerationService) {}

  @Post(':id/hide')
  @UseGuards(WriteThrottlerGuard)
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Deactivate the group (status hidden) with a reason; written to the history as hide_group. Its upcoming published events are hidden under it and come back with it. The group’s admins are e-mailed with the reason. Resolves the open reports of the group and of those events.',
  })
  @ApiResponse({ status: 204, description: 'Deactivated' })
  @ApiResponse({ status: 400, description: 'Missing or too long reason' })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({
    status: 409,
    description: 'GROUP_INACTIVE or GROUP_ALREADY_HIDDEN',
  })
  async hide(
    @Param('id') id: string,
    @Body() body: HideEventDto,
    @User() user: Identity,
  ): Promise<void> {
    await this.moderation.hideGroup(id, user.id, body.reason);
  }

  @Post(':id/unhide')
  @UseGuards(WriteThrottlerGuard)
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Restore a group the superadmin deactivated (active again) with the events it hid; its hide_group is marked reverted.',
  })
  @ApiResponse({ status: 204, description: 'Restored' })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({
    status: 409,
    description:
      'GROUP_NOT_HIDDEN or GROUP_WITHOUT_ADMIN (nobody would run it)',
  })
  async unhide(@Param('id') id: string, @User() user: Identity): Promise<void> {
    await this.moderation.unhideGroup(id, user.id);
  }
}
