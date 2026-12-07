import { InviteLookupThrottlerGuard } from '@/modules/friendship/controllers/invite-lookup-throttler.guard';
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
  CreateGroupInviteLinkDto,
  GroupEmailInviteDto,
  GroupEmailInvitesResponseDto,
  GroupInviteLinkDto,
  GroupInviteLinksResponseDto,
  GroupInviteLookupResponseDto,
  SendGroupInviteEmailDto,
} from './dto/group-invite.dto';

const toLink = (link: GroupInviteView): GroupInviteLinkDto => ({
  id: link.id,
  code: link.code,
  url: link.url,
  expiresAt: link.expiresAt.toISOString(),
  maxUses: link.maxUses,
  useCount: link.useCount,
  createdBy: link.createdBy,
});

const toEmailInvite = (invite: PendingEmailInvite): GroupEmailInviteDto => ({
  id: invite.id,
  email: invite.email,
  expiresAt: invite.expiresAt.toISOString(),
});

/**
 * Pozvánka do skupiny (#352): the admins manage the group's shared links under
 * /groups/:id/invite-links and the personal invites under /groups/:id/email-invites; the invitee
 * opens and accepts either under /group-invites/:code.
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

  @Get('groups/:id/invite-links')
  @UseGuards(AuthenticatedUserGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "The group's shared links that still work, newest first, with who created each; only an active admin (#352)",
  })
  @ApiResponse({ status: 200, type: GroupInviteLinksResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  async links(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<GroupInviteLinksResponseDto> {
    const links = await this.invites.listLinks(id, user.id);
    return { links: links.map(toLink) };
  }

  @Post('groups/:id/invite-links')
  @HttpCode(201)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Create one more shared link: valid 1 hour to 14 days, for 1–50 people; the group’s other links stay (#352)',
  })
  @ApiResponse({ status: 201, type: GroupInviteLinkDto })
  @ApiResponse({
    status: 400,
    description: 'validHours or maxUses missing, not whole or out of range',
  })
  @ApiResponse({
    status: 409,
    description:
      'GROUP_INACTIVE, or GROUP_INVITE_LINK_LIMIT (20 links working at once)',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'Not an admin of the group, EMAIL_NOT_VERIFIED, or USER_BLOCKED',
  })
  @ApiResponse({ status: 404, description: 'No such group' })
  async createLink(
    @Param('id') id: string,
    @Body() body: CreateGroupInviteLinkDto,
    @User() user: Identity,
  ): Promise<GroupInviteLinkDto> {
    return toLink(
      await this.invites.createLink(id, user.id, {
        validHours: body.validHours,
        maxUses: body.maxUses,
      }),
    );
  }

  @Delete('groups/:id/invite-links/:linkId')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Revoke one shared link, any admin’s: nobody joins through it any more (#352)',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({
    status: 404,
    description: 'No such group, or GROUP_INVITE_NOT_FOUND (gone already)',
  })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  async revokeLink(
    @Param('id') id: string,
    @Param('linkId') linkId: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.invites.revokeLink(id, user.id, linkId);
  }

  @Get('groups/:id/email-invites')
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

  @Post('groups/:id/email-invites')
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

  @Delete('groups/:id/email-invites/:inviteId')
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

  @Get('groups/:id/preview')
  // shared from „Sdílet stránku skupiny“: crawlers ask per share, the public-read limit
  @UseGuards(PublicReadThrottlerGuard)
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({
    summary:
      'Link preview of a group’s page for WhatsApp, Messenger, iMessage… (Open Graph HTML, QA-A018)',
    description:
      'nginx sends link-preview crawlers of /skupiny/:id here. An active group gets its name, activity, locality, member count and photo; an unknown or deactivated one the generic page, also 200. A person is sent on to /skupiny/:id?z=nahled by a meta refresh.',
  })
  @ApiProduces('text/html')
  @ApiResponse({ status: 200, description: 'The preview page' })
  @ApiResponse({ status: 429, description: 'Too many requests from one IP' })
  pagePreview(@Param('id') id: string): Promise<string> {
    return this.invites.pagePreview(id);
  }

  @Get('group-invites/:code/preview')
  // crawlers of Meta and Apple come from many IPs and ask again per share: the generous
  // public-read limit, as the friend's invite preview (#475)
  @UseGuards(PublicReadThrottlerGuard)
  @Header('Content-Type', 'text/html; charset=utf-8')
  // 5 minutes, not the friend's hour: a revoked or used-up link shouldn't keep showing the group
  @Header('Cache-Control', 'public, max-age=300')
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
