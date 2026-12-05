import { InviteLookupThrottlerGuard } from '@/modules/friendship/controllers/invite-lookup-throttler.guard';
import {
  GROUP_INVITE_DEFAULT_MAX_USES,
  GROUP_INVITE_DEFAULT_VALID_DAYS,
} from '@/modules/group/domain/invite';
import type { PendingEmailInvite } from '@/modules/group/repositories/group-invite.repository';
import {
  GroupInviteService,
  type GroupInviteView,
} from '@/modules/group/services/group-invite.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AuthenticatedUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import {
  PublicReadThrottlerGuard,
  WriteThrottlerGuard,
} from '@/shared/rate-limit/rate-limit.guards';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  AcceptGroupInviteResponseDto,
  CreateGroupInviteDto,
  GroupEmailInviteDto,
  GroupEmailInvitesResponseDto,
  GroupInviteLookupResponseDto,
  GroupInviteResponseDto,
  GroupInviteStateResponseDto,
  SendGroupInviteEmailDto,
} from './dto/group-invite.dto';

const toResponse = (invite: GroupInviteView): GroupInviteResponseDto => ({
  code: invite.code,
  url: invite.url,
  expiresAt: invite.expiresAt.toISOString(),
  isExpired: invite.isExpired,
  maxUses: invite.maxUses,
  useCount: invite.useCount,
  isUsedUp: invite.isUsedUp,
});

const toEmailInvite = (invite: PendingEmailInvite): GroupEmailInviteDto => ({
  id: invite.id,
  email: invite.email,
  expiresAt: invite.expiresAt.toISOString(),
});

/**
 * Pozvánka do skupiny (#352): the admins manage the group's shared link and the personal invites
 * by e-mail under /groups/:id/invite, the invitee opens and accepts either under
 * /group-invites/:code.
 */
@ApiTags('groups')
@Controller()
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class GroupInvitesController {
  constructor(private readonly invites: GroupInviteService) {}

  @Get('groups/:id/invite')
  @UseGuards(AuthenticatedUserGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "The group's invite link, expired too, or null; only an active admin (#352)",
  })
  @ApiResponse({ status: 200, type: GroupInviteStateResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  async get(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<GroupInviteStateResponseDto> {
    const invite = await this.invites.get(id, user.id);
    return { invite: invite ? toResponse(invite) : null };
  }

  @Post('groups/:id/invite')
  @HttpCode(200)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Create the shared invite link, or a new one: valid 1, 7 or 14 days (default 7), for at most 1, 5, 10 or 25 people (default 10); the old link stops working at once (#352)',
  })
  @ApiResponse({ status: 200, type: GroupInviteResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'Not an admin of the group, EMAIL_NOT_VERIFIED, or USER_BLOCKED',
  })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  async create(
    @Param('id') id: string,
    @Body() body: CreateGroupInviteDto,
    @User() user: Identity,
  ): Promise<GroupInviteResponseDto> {
    return toResponse(
      await this.invites.create(id, user.id, {
        validDays: body.validDays ?? GROUP_INVITE_DEFAULT_VALID_DAYS,
        maxUses: body.maxUses ?? GROUP_INVITE_DEFAULT_MAX_USES,
      }),
    );
  }

  @Delete('groups/:id/invite')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Revoke the invite link: nobody joins through it any more (#352)',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  async revoke(@Param('id') id: string, @User() user: Identity): Promise<void> {
    await this.invites.revoke(id, user.id);
  }

  @Get('groups/:id/invite/emails')
  @UseGuards(AuthenticatedUserGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'The personal invites by e-mail that still wait, newest first; only an active admin (#352)',
  })
  @ApiResponse({ status: 200, type: GroupEmailInvitesResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  async emailInvites(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<GroupEmailInvitesResponseDto> {
    const invites = await this.invites.listEmailInvites(id, user.id);
    return { invites: invites.map(toEmailInvite) };
  }

  @Post('groups/:id/invite/email')
  @HttpCode(201)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Send a personal invite to an e-mail address: its own link, valid 14 days, used once and only by an account on that address (#352)',
    description:
      'An earlier invite to the same address stops working. At most 20 per group in 24 hours, revoked ones included. The address is shown to the group’s admins in the list, never logged.',
  })
  @ApiResponse({ status: 201, type: GroupEmailInviteDto })
  @ApiResponse({ status: 400, description: 'Invalid e-mail' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'Not an admin of the group, EMAIL_NOT_VERIFIED, or USER_BLOCKED',
  })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  @ApiResponse({ status: 429, description: 'GROUP_INVITE_EMAIL_LIMIT' })
  @ApiResponse({ status: 502, description: 'GROUP_INVITE_EMAIL_FAILED' })
  async sendByEmail(
    @Param('id') id: string,
    @Body() body: SendGroupInviteEmailDto,
    @User() user: Identity,
  ): Promise<GroupEmailInviteDto> {
    return toEmailInvite(
      await this.invites.sendByEmail(id, user.id, body.email),
    );
  }

  @Delete('groups/:id/invite/emails/:inviteId')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Revoke a waiting personal invite: its link stops working (#352)',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({
    status: 404,
    description: 'No such group, or GROUP_INVITE_NOT_FOUND (no longer waits)',
  })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  async revokeEmailInvite(
    @Param('id') id: string,
    @Param('inviteId') inviteId: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.invites.revokeEmailInvite(id, user.id, inviteId);
  }

  @Get('group-invites/:code/preview')
  // crawlers of Meta and Apple come from many IPs and ask again per share: the generous
  // public-read limit, as the friend's invite preview (#475)
  @UseGuards(PublicReadThrottlerGuard)
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=3600')
  @ApiOperation({
    summary:
      'Link preview of a group invite for WhatsApp, Messenger, iMessage… (Open Graph HTML, #352)',
    description:
      'nginx sends link-preview crawlers of /pozvanka-do-skupiny/:code here. A usable code gets the group’s name, activity, locality, member count and photo; any code that leads nowhere the generic page, also 200. A person is sent on to /pozvanka-do-skupiny/:code?z=nahled by a meta refresh.',
  })
  @ApiProduces('text/html')
  @ApiResponse({ status: 200, description: 'The preview page' })
  @ApiResponse({ status: 429, description: 'Too many requests from one IP' })
  preview(@Param('code') code: string): Promise<string> {
    return this.invites.preview(code);
  }

  @Get('group-invites/:code')
  @UseGuards(InviteLookupThrottlerGuard)
  @ApiOperation({
    summary: 'Where a group invite leads: the group and until when (#352)',
  })
  @ApiResponse({ status: 200, type: GroupInviteLookupResponseDto })
  @ApiResponse({
    status: 404,
    description:
      'GROUP_INVITE_NOT_FOUND: unknown, replaced, revoked, expired or used-up code, or a deactivated group — all alike',
  })
  @ApiResponse({ status: 429, description: 'Too many lookups from one IP' })
  async lookup(
    @Param('code') code: string,
  ): Promise<GroupInviteLookupResponseDto> {
    const { groupId, expiresAt, kind } = await this.invites.lookup(code);
    return { groupId, expiresAt: expiresAt.toISOString(), kind };
  }

  @Post('group-invites/:code/accept')
  @HttpCode(200)
  // #236: joining needs a verified e-mail, as POST /groups/:id/join does
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Join through the invite: an active member at once, also of a closed group; a waiting request is approved (#352)',
  })
  @ApiResponse({ status: 200, type: AcceptGroupInviteResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'EMAIL_NOT_VERIFIED, USER_BLOCKED, MEMBER_BLOCKED (blocked in this group, #63), or GROUP_INVITE_OTHER_EMAIL (a personal invite opened by an account on another address)',
  })
  @ApiResponse({
    status: 404,
    description:
      'GROUP_INVITE_NOT_FOUND, also when the link’s last place went meanwhile',
  })
  @ApiResponse({ status: 409, description: 'MEMBERSHIP_CHANGED (rare)' })
  async accept(
    @Param('code') code: string,
    @User() user: Identity,
  ): Promise<AcceptGroupInviteResponseDto> {
    return this.invites.accept(code, { id: user.id, email: user.email });
  }
}
