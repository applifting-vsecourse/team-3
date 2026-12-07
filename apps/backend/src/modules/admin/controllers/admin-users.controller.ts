import { UserModerationService } from '@/modules/admin/services/user-moderation.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AdminGuard } from '@/shared/auth/guards/admin.guard';
import { WriteThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Body,
  Controller,
  Get,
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
import { BlockUserDto } from './dto/block-user.dto';

/**
 * The superadmin's interventions on users (PO 26. 11., B-063); their list is „Akce a lidé“ (#353). Behind
 * `AdminGuard` like `/admin/events`: 401 without a session, 403 `NOT_ADMIN` for anyone else.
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
export class AdminUsersController {
  constructor(private readonly moderation: UserModerationService) {}

  @Get('users/:id/block-preview')
  @ApiOperation({
    summary:
      'What a block would do (#71, „Co se stane“): the upcoming published events the user organizes and how many people are signed up, the groups they run with their members, the open reports a block resolves.',
  })
  @ApiResponse({ status: 200, description: 'The preview' })
  @ApiResponse({ status: 404, description: 'No such user' })
  async blockPreview(@Param('id') id: string): Promise<{
    name: string;
    upcomingEvents: number;
    signedUp: number;
    groups: { id: string; name: string; members: number }[];
    openReports: number;
  }> {
    return this.moderation.blockPreview(id);
  }

  @Post('users/:id/block')
  @UseGuards(WriteThrottlerGuard)
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Block the user with a reason and its kind: their sessions end and every signed-in action is 403 USER_BLOCKED; written to the history as block_user, and the user gets an e-mail with the reason. ' +
      'Their upcoming events are cancelled (the people signed up are e-mailed) or deactivated (they get a notice, and the events come back with unblocking), as `upcoming` says, in the same transaction (#71, QA-A025). ' +
      'Resolves the open reports of the profile and of the upcoming published events the user organizes (the ones the block cancels or deactivates). Reports on their groups, ratings and past events stay open.',
  })
  @ApiResponse({ status: 204, description: 'Blocked' })
  @ApiResponse({
    status: 400,
    description: 'Missing or too long reason, unknown reasonKind or upcoming',
  })
  @ApiResponse({ status: 404, description: 'No such user' })
  @ApiResponse({
    status: 409,
    description:
      'CANNOT_BLOCK_SELF, CANNOT_BLOCK_ADMIN or USER_ALREADY_BLOCKED',
  })
  async block(
    @Param('id') id: string,
    @Body() body: BlockUserDto,
    @User() user: Identity,
  ): Promise<void> {
    await this.moderation.blockUser(id, user.id, {
      reason: body.reason,
      reasonKind: body.reasonKind,
      upcoming: body.upcoming,
    });
  }

  @Post('users/:id/unblock')
  @UseGuards(WriteThrottlerGuard)
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Unblock the user; their block_user is marked reverted and the events it only deactivated are published again (#71). Cancelled ones stay cancelled.',
  })
  @ApiResponse({ status: 204, description: 'Unblocked' })
  @ApiResponse({ status: 404, description: 'No such user' })
  @ApiResponse({ status: 409, description: 'USER_NOT_BLOCKED' })
  async unblock(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.moderation.unblockUser(id, user.id);
  }
}
