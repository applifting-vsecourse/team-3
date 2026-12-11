import { InviteLookupThrottlerGuard } from '@/modules/friendship/controllers/invite-lookup-throttler.guard';
import { GroupInviteService } from '@/modules/group/services/group-invite.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import {
  PublicReadThrottlerGuard,
  WriteThrottlerGuard,
} from '@/shared/rate-limit/rate-limit.guards';
import {
  Body,
  Controller,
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
  GroupEmailInviteDto,
  GroupInviteLinkDto,
  GroupInviteLookupResponseDto,
  SendGroupInviteEmailDto,
} from './dto/group-invite.dto';

/**
 * Pozvánka do skupiny (#352, #742): the admins create a one-time link under
 * /groups/:id/invite-links or send one under /groups/:id/email-invites; the invitee opens and
 * accepts either under /group-invites/:code. Nothing is listed or revoked: an invite expires
 * after 7 days or is used up by the first who joins (PO 7. 12.).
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

  @Post('groups/:id/invite-links')
  @HttpCode(201)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Create a one-time link: valid 7 days, used up by the first who joins; the group’s other links stay (#742)',
  })
  @ApiResponse({ status: 201, type: GroupInviteLinkDto })
  @ApiResponse({
    status: 409,
    description:
      'GROUP_INACTIVE, or GROUP_INVITE_LINK_LIMIT (50 unused links at once)',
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
    @User() user: Identity,
  ): Promise<GroupInviteLinkDto> {
    const link = await this.invites.createLink(id, user.id);
    return { url: link.url, expiresAt: link.expiresAt.toISOString() };
  }

  @Post('groups/:id/email-invites')
  @HttpCode(201)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Send a one-time link by e-mail: valid 7 days, for whoever opens it (#742)',
    description:
      'The address only addresses the e-mail: it is neither stored nor logged. At most 20 per group and 30 per sender in 24 hours.',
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
  @ApiResponse({
    status: 409,
    description:
      'GROUP_INACTIVE, GROUP_INVITE_ALREADY_MEMBER or GROUP_INVITE_BLOCKED',
  })
  @ApiResponse({ status: 429, description: 'GROUP_INVITE_EMAIL_LIMIT' })
  @ApiResponse({ status: 502, description: 'GROUP_INVITE_EMAIL_FAILED' })
  async sendByEmail(
    @Param('id') id: string,
    @Body() body: SendGroupInviteEmailDto,
    @User() user: Identity,
  ): Promise<GroupEmailInviteDto> {
    const { expiresAt } = await this.invites.sendByEmail(
      id,
      user.id,
      body.email,
    );
    return { expiresAt: expiresAt.toISOString() };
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
  // 5 minutes, not the friend's hour: a used-up link shouldn't keep showing the group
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
      'GROUP_INVITE_NOT_FOUND: unknown, expired or used-up code, or a deactivated group. A real code of an active group, used up or expired, carries `groupId`, so the person can ask to join there (#742)',
  })
  @ApiResponse({ status: 429, description: 'Too many lookups from one IP' })
  async lookup(
    @Param('code') code: string,
  ): Promise<GroupInviteLookupResponseDto> {
    const { groupId, expiresAt } = await this.invites.lookup(code);
    return { groupId, expiresAt: expiresAt.toISOString() };
  }

  @Post('group-invites/:code/accept')
  @HttpCode(200)
  // #236: joining needs a verified e-mail, as POST /groups/:id/join does
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Join through the invite and use it up: an active member at once, also of a closed group; a waiting request is approved (#352, #742)',
  })
  @ApiResponse({ status: 200, type: AcceptGroupInviteResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'EMAIL_NOT_VERIFIED, USER_BLOCKED, or MEMBER_BLOCKED (blocked in this group, #63)',
  })
  @ApiResponse({
    status: 404,
    description:
      'GROUP_INVITE_NOT_FOUND, also when someone else used it meanwhile; with `groupId` as at the lookup',
  })
  @ApiResponse({ status: 409, description: 'MEMBERSHIP_CHANGED (rare)' })
  async accept(
    @Param('code') code: string,
    @User() user: Identity,
  ): Promise<AcceptGroupInviteResponseDto> {
    return this.invites.accept(code, user.id);
  }
}
