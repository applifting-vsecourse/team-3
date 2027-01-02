import type {
  GroupAnnouncement,
  GroupAnnouncements,
} from '@/modules/group/domain/announcement';
import type { GroupDetail } from '@/modules/group/domain/group';
import type { GroupMembers } from '@/modules/group/domain/membership';
import { GroupsService } from '@/modules/group/services/groups.service';
import { peopleIds } from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { PersonPhotoService } from '@/modules/person/services/person-photo.service';
import { OptionalUser } from '@/shared/auth/decorators/optional-user.decorator';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AuthenticatedUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import { OptionalUserGuard } from '@/shared/auth/guards/optional-user.guard';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import {
  ImageUpload,
  uploadedBytes,
  type UploadedImageFile,
} from '@/shared/image/image-upload';
import {
  CreateThrottlerGuard,
  PublicReadThrottlerGuard,
  WriteThrottlerGuard,
} from '@/shared/rate-limit/rate-limit.guards';
import { RequestMessageDto } from '@/shared/request-message/dto/request-message.dto';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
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
  CreateGroupAnnouncementDto,
  GroupAnnouncementDto,
  GroupAnnouncementsResponseDto,
} from './dto/group-announcement.dto';
import { CreateGroupDto, UpdateGroupDto } from './dto/group-input.dto';
import {
  GroupMembersResponseDto,
  JoinGroupResponseDto,
} from './dto/group-members.response.dto';
import {
  GroupDetailResponseDto,
  GroupResponseDto,
} from './dto/group.response.dto';
import { ListGroupsQueryDto } from './dto/list-groups.query.dto';

// Reading is public: visitors find groups without an account (US-16).
@ApiTags('groups')
@Controller('groups')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class GroupsController {
  constructor(
    private readonly groupsService: GroupsService,
    private readonly personNames: PersonNameService,
    private readonly personPhotos: PersonPhotoService,
  ) {}

  /** The group page with its admins named as the viewer may see them, and its rating. */
  private async detailResponse(
    group: GroupDetail,
    viewerId: string | null,
  ): Promise<GroupDetailResponseDto> {
    const [close, rating] = await Promise.all([
      this.personNames.closeTo(viewerId, peopleIds(group.admins)),
      this.groupsService.getRating(group.id),
    ]);
    return GroupDetailResponseDto.fromDetail(group, close, rating);
  }

  /** #346: an admin sees the full names of the members and applicants. */
  private async membersResponse(
    members: GroupMembers,
    viewerId: string,
  ): Promise<GroupMembersResponseDto> {
    const ids = [
      ...members.requests,
      ...members.members,
      ...members.blocked,
    ].map((entry) => entry.userId);
    const [close, photos] = await Promise.all([
      this.personNames.closeTo(viewerId, ids),
      this.personPhotos.photosFor(viewerId, ids),
    ]);
    return GroupMembersResponseDto.fromDomain(members, close, photos);
  }

  private async announcementsResponse(
    announcements: GroupAnnouncements,
    viewerId: string,
  ): Promise<GroupAnnouncementsResponseDto> {
    const close = await this.personNames.closeTo(
      viewerId,
      peopleIds(announcements.announcements.map((a) => a.sender)),
    );
    return GroupAnnouncementsResponseDto.fromDomain(announcements, close);
  }

  private async announcementResponse(
    announcement: GroupAnnouncement,
    viewerId: string,
  ): Promise<GroupAnnouncementDto> {
    const close = await this.personNames.closeTo(viewerId, [
      announcement.sender.id,
    ]);
    return GroupAnnouncementDto.fromDomain(announcement, close);
  }

  @Get()
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Active public and closed groups that recruit (#606), by name, at most 200; a signed-in viewer also gets their own membership on each (QA-05)',
  })
  @ApiResponse({ status: 200, type: [GroupResponseDto] })
  @ApiResponse({ status: 400, description: 'Invalid filter' })
  async list(
    @Query() query: ListGroupsQueryDto,
    @OptionalUser() viewer: Identity | null,
  ): Promise<GroupResponseDto[]> {
    const groups = await this.groupsService.getActiveGroups(
      {
        localityId: query.localityId,
        activityIds: query.activityId,
        categoryIds: query.categoryId,
        q: query.q,
        upcoming: query.upcoming,
      },
      viewer?.id ?? null,
    );
    return groups.map(GroupResponseDto.fromDomain);
  }

  @Get(':id/similar')
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Podobné skupiny on a group page (#361): up to 4 active groups of the same activity that recruit, the same locality first, then the nearest',
    description:
      'The same cards as the list, a signed-in viewer also gets their own membership on each. The group itself is never in it; an empty array when there is none.',
  })
  @ApiResponse({ status: 200, type: [GroupResponseDto] })
  @ApiResponse({ status: 404, description: 'No such group' })
  async similar(
    @Param('id') id: string,
    @OptionalUser() viewer: Identity | null,
  ): Promise<GroupResponseDto[]> {
    const groups = await this.groupsService.getSimilarGroups(
      id,
      viewer?.id ?? null,
    );
    return groups.map(GroupResponseDto.fromDomain);
  }

  @Get(':id')
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiOperation({
    summary:
      'A group page, deactivated groups included; a signed-in viewer also gets their own membership',
  })
  @ApiResponse({ status: 200, type: GroupDetailResponseDto })
  @ApiResponse({ status: 404, description: 'No such group' })
  async detail(
    @Param('id') id: string,
    @OptionalUser() viewer: Identity | null,
  ): Promise<GroupDetailResponseDto> {
    return this.detailResponse(
      await this.groupsService.getGroup(id, viewer?.id ?? null),
      viewer?.id ?? null,
    );
  }

  @Post()
  // B-011: founding a group needs a verified e-mail
  @UseGuards(VerifiedUserGuard, CreateThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Found a group; the founder becomes its admin' })
  @ApiResponse({ status: 201, type: GroupDetailResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid or unknown field' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description: 'EMAIL_NOT_VERIFIED, or USER_BLOCKED',
  })
  async create(
    @Body() body: CreateGroupDto,
    @User() user: Identity,
  ): Promise<GroupDetailResponseDto> {
    const group = await this.groupsService.createGroup(
      {
        name: body.name,
        description: body.description ?? null,
        activityId: body.activityId,
        localityId: body.localityId,
        type: body.type,
      },
      user.id,
    );
    return this.detailResponse(group, user.id);
  }

  @Patch(':id')
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Change a group; only its admins may' })
  @ApiResponse({ status: 200, type: GroupDetailResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid or unknown field' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({
    status: 409,
    description:
      'GROUP_INACTIVE, or GROUP_CHANGED_MEANWHILE (saved by another admin since expectedUpdatedAt, QA-A434)',
  })
  async update(
    @Param('id') id: string,
    @Body() { expectedUpdatedAt, ...body }: UpdateGroupDto,
    @User() user: Identity,
  ): Promise<GroupDetailResponseDto> {
    const group = await this.groupsService.updateGroup(
      id,
      body,
      user.id,
      expectedUpdatedAt ? new Date(expectedUpdatedAt) : undefined,
    );
    return this.detailResponse(group, user.id);
  }

  @Put(':id/image')
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ImageUpload()
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "Upload the group's own photo (#77), replacing the previous one; only its admins",
    description:
      "JPEG, PNG or WebP by the file's content, at most 5 MB. The group then has `imageKey`; the photo is at GET /api/images/{imageKey}.",
  })
  @ApiResponse({ status: 200, type: GroupDetailResponseDto })
  @ApiResponse({
    status: 400,
    description: 'No file, or not JPEG/PNG/WebP (Czech message)',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'Not an admin of the group, EMAIL_NOT_VERIFIED, or USER_BLOCKED',
  })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  async setImage(
    @Param('id') id: string,
    @UploadedFile() file: UploadedImageFile | undefined,
    @User() user: Identity,
  ): Promise<GroupDetailResponseDto> {
    return this.detailResponse(
      await this.groupsService.setGroupImage(id, user.id, uploadedBytes(file)),
      user.id,
    );
  }

  @Delete(':id/image')
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "Remove the group's own photo (#77): the activity's photo shows again; only its admins",
  })
  @ApiResponse({ status: 200, type: GroupDetailResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'Not an admin of the group, EMAIL_NOT_VERIFIED, or USER_BLOCKED',
  })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  async removeImage(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<GroupDetailResponseDto> {
    return this.detailResponse(
      await this.groupsService.setGroupImage(id, user.id, null),
      user.id,
    );
  }

  @Post(':id/join')
  @HttpCode(200)
  // #236 (S-5): joining or asking to join needs a verified e-mail, like
  // founding a group; leaving and withdrawing a request don't
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Join a public group at once, or ask to join a closed one with an optional message for the admins (#175); asking again while a request waits changes nothing: the message is not replaced',
  })
  @ApiResponse({ status: 200, type: JoinGroupResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'Invalid body: the message is not text or has more than 500 characters',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'EMAIL_NOT_VERIFIED (only a session from before #236, when an unverified e-mail could still sign in), USER_BLOCKED, or MEMBER_BLOCKED (blocked in this group)',
  })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({
    status: 409,
    description:
      'GROUP_INACTIVE, GROUP_NOT_RECRUITING (#606: the group paused recruiting and the user is neither in nor waiting), or MEMBERSHIP_CHANGED (rare: a second join at the same moment lost, and the membership went again before it could be read; try again). A second join that loses the race otherwise answers 200 like the first (S-3)',
  })
  async join(
    @Param('id') id: string,
    @Body() body: RequestMessageDto,
    @User() user: Identity,
  ): Promise<JoinGroupResponseDto> {
    return this.groupsService.join(id, user.id, body.message ?? null);
  }

  @Post(':id/leave')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Leave the group, or withdraw a pending request',
    description:
      "Leaving also withdraws the user's places and waiting requests on the group's upcoming members-only events, in the same transaction (#266). Public, private and past events, and the user's own events, stay as they are. After the commit the organizer of each event where an approved place was freed gets participant-left, as when someone leaves the event; a withdrawn request tells nobody.",
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 404, description: 'No such group, or NOT_MEMBER' })
  @ApiResponse({ status: 409, description: 'LAST_ADMIN' })
  async leave(@Param('id') id: string, @User() user: Identity): Promise<void> {
    await this.groupsService.leave(id, user.id);
  }

  @Get(':id/members')
  @UseGuards(AuthenticatedUserGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Pending requests, active members and blocked users (#63); only an admin of the group',
  })
  @ApiResponse({ status: 200, type: GroupMembersResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({ status: 404, description: 'No such group' })
  async members(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<GroupMembersResponseDto> {
    return this.membersResponse(
      await this.groupsService.getMembers(id, user.id),
      user.id,
    );
  }

  @Post(':id/requests/:userId/approve')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Approve a pending request; any admin of the group',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({
    status: 409,
    description:
      'NOT_PENDING: the request is not waiting, also when another admin decided it a moment ago (S-3)',
  })
  async approve(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.groupsService.approveRequest(id, user.id, userId);
  }

  @Post(':id/members/:userId/admin')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Hand the group over (#466): the active member becomes an admin, the calling admin a member',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({
    status: 409,
    description:
      'NOT_ACTIVE_MEMBER: not an active member (a request, a block, an admin already, oneself, or left meanwhile); GROUP_INACTIVE',
  })
  async transferAdmin(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.groupsService.transferAdmin(id, user.id, userId);
  }

  @Post(':id/members/:userId/remove')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Remove an active member (#63): they give up the group’s upcoming members-only events and may join again',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({
    status: 409,
    description:
      'NOT_REMOVABLE: not an active member (an admin, a request, a block, oneself, or left meanwhile); GROUP_INACTIVE',
  })
  async removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.groupsService.removeMember(id, user.id, userId);
  }

  @Post(':id/members/:userId/block')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Block an active member or an applicant (#63): they give up and no longer see any of the group’s events, and can’t join again until unblocked',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({
    status: 409,
    description:
      'NOT_BLOCKABLE: an admin, oneself, blocked already, or not in the group (any more); GROUP_INACTIVE',
  })
  async blockMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.groupsService.blockMember(id, user.id, userId);
  }

  @Post(':id/members/:userId/unblock')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Unblock a user (#63): the block goes, they may join or ask again',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({
    status: 409,
    description: 'NOT_BLOCKED: not blocked (any more); GROUP_INACTIVE',
  })
  async unblockMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.groupsService.unblockMember(id, user.id, userId);
  }

  @Post(':id/requests/:userId/reject')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Reject a pending request; it is removed, so the user can ask again',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({
    status: 409,
    description:
      'NOT_PENDING: the request is not waiting, also when another admin decided it a moment ago (S-3)',
  })
  async reject(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.groupsService.rejectRequest(id, user.id, userId);
  }

  @Get(':id/announcements')
  @UseGuards(AuthenticatedUserGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "The group's announcements, newest first (#194); only its active members and admins",
  })
  @ApiResponse({ status: 200, type: GroupAnnouncementsResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description: 'NOT_GROUP_MEMBER: not an active member of the group',
  })
  @ApiResponse({ status: 404, description: 'No such group' })
  async announcements(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<GroupAnnouncementsResponseDto> {
    return this.announcementsResponse(
      await this.groupsService.getAnnouncements(id, user.id),
      user.id,
    );
  }

  @Post(':id/announcements')
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Send an announcement to every active member by e-mail and show it on the group page (#194); only an admin, at most 10 a day',
  })
  @ApiResponse({ status: 201, type: GroupAnnouncementDto })
  @ApiResponse({
    status: 400,
    description: 'Missing subject or text, or too long',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({ status: 409, description: 'GROUP_INACTIVE' })
  @ApiResponse({
    status: 429,
    description: 'ANNOUNCEMENT_LIMIT: the group sent 10 today (Prague day)',
  })
  async sendAnnouncement(
    @Param('id') id: string,
    @Body() body: CreateGroupAnnouncementDto,
    @User() user: Identity,
  ): Promise<GroupAnnouncementDto> {
    return this.announcementResponse(
      await this.groupsService.sendAnnouncement(id, user.id, {
        subject: body.subject,
        body: body.body,
      }),
      user.id,
    );
  }

  @Post(':id/deactivate')
  @HttpCode(204)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Deactivate the group (not delete): it leaves the list, nobody joins, waiting requests are removed; only an admin',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({ status: 403, description: 'Not an admin of the group' })
  @ApiResponse({ status: 404, description: 'No such group' })
  @ApiResponse({
    status: 409,
    description: 'GROUP_INACTIVE: already deactivated',
  })
  async deactivate(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<void> {
    await this.groupsService.deactivateGroup(id, user.id);
  }
}
