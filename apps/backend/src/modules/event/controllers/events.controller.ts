import type {
  EventDetailView,
  EventManagementView,
} from '@/modules/event/domain/event';
import {
  decodeCursor,
  NEXT_CURSOR_HEADER,
} from '@/modules/event/domain/event-cursor';
import type {
  EventMessage,
  EventMessages,
} from '@/modules/event/domain/event-message';
import { EventsService } from '@/modules/event/services/events.service';
import { peopleIds } from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { OptionalUser } from '@/shared/auth/decorators/optional-user.decorator';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AuthenticatedUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import { OptionalUserGuard } from '@/shared/auth/guards/optional-user.guard';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import { Config } from '@/shared/config/config.service';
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
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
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
import type { Response } from 'express';
import { CancelEventDto } from './dto/cancel-event.dto';
import { CreateEventDto } from './dto/create-event.dto';
import { CreatedEventResponseDto } from './dto/created-event.response.dto';
import { DecideRequestsDto } from './dto/decide-requests.dto';
import { EventDetailResponseDto } from './dto/event-detail.response.dto';
import {
  CreateEventMessageDto,
  EventMessageDto,
  EventMessagesResponseDto,
} from './dto/event-message.dto';
import { EventParticipantsResponseDto } from './dto/event-participants.response.dto';
import {
  ListEventsQueryDto,
  toPublicEventFilters,
} from './dto/list-events.query.dto';
import { PublicEventResponseDto } from './dto/public-event.response.dto';
import { UpdateEventDto } from './dto/update-event.dto';

// Public on purpose: visitors browse upcoming events without an account (US-02).
@ApiTags('events')
@Controller('events')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly config: Config,
    private readonly personNames: PersonNameService,
  ) {}

  /** #346: the detail with the organizer and the participants named as the viewer may see them. */
  private async detailResponse(
    event: EventDetailView,
    viewerId: string | null,
  ): Promise<EventDetailResponseDto> {
    const close = await this.personNames.closeTo(
      viewerId,
      peopleIds([event.organizer], event.participants ?? []),
    );
    return EventDetailResponseDto.fromDomain(event, close);
  }

  /** #346: who manages the event sees the full names of its participants and applicants. */
  private async managementResponse(
    view: EventManagementView,
    viewerId: string,
  ): Promise<EventParticipantsResponseDto> {
    const close = await this.personNames.closeTo(
      viewerId,
      peopleIds(view.participants, view.requests),
    );
    return EventParticipantsResponseDto.fromDomain(view, close);
  }

  private async messagesResponse(
    messages: EventMessages,
    viewerId: string,
  ): Promise<EventMessagesResponseDto> {
    const close = await this.personNames.closeTo(
      viewerId,
      peopleIds(messages.messages.map((message) => message.sender)),
    );
    return EventMessagesResponseDto.fromDomain(messages, close);
  }

  private async messageResponse(
    message: EventMessage,
    viewerId: string,
  ): Promise<EventMessageDto> {
    const close = await this.personNames.closeTo(viewerId, [message.sender.id]);
    return EventMessageDto.fromDomain(message, close);
  }

  @Get()
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Upcoming public events, soonest first or the most interest first (sort=popular), at most 200 (list, map and landing page); with past=true the events that are over, newest first (Proběhlé, #61)',
    description:
      'For a signed-in caller, the events of a group that blocked them are left out (#63).',
  })
  @ApiResponse({ status: 200, type: [PublicEventResponseDto] })
  @ApiResponse({ status: 400, description: 'Invalid filter' })
  async list(
    @Query() query: ListEventsQueryDto,
    @OptionalUser() viewer: Identity | null,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PublicEventResponseDto[]> {
    const { events, nextCursor } = await this.eventsService.getPublicEventsPage(
      // a group that blocked the viewer shows them none of its events (#63)
      { ...toPublicEventFilters(query), viewerId: viewer?.id },
      {
        sort: query.sort,
        limit: query.limit,
        after: query.after ? decodeCursor(query.after) : undefined,
      },
    );
    if (nextCursor) response.setHeader(NEXT_CURSOR_HEADER, nextCursor);
    // the session only adds the viewer's own role on each card (QA-06)
    const withRoles = await this.eventsService.withViewerRoles(
      events,
      viewer?.id ?? null,
    );
    // #346: whose full name the viewer sees among the organizers
    const close = await this.personNames.closeTo(
      viewer?.id ?? null,
      peopleIds(withRoles.map((event) => event.organizer)),
    );
    return withRoles.map((event) =>
      PublicEventResponseDto.fromDomain(event, close),
    );
  }

  @Post()
  @UseGuards(VerifiedUserGuard, CreateThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "Create an event; the organizer is the signed-in user (B-021), with a verified e-mail. With groupId it is the group's event, created by any of its admins (B-055)",
  })
  @ApiResponse({ status: 201, type: CreatedEventResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'Invalid field: e.g. min below 1, max below min, start in the past, unknown activity',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 402,
    description:
      'PLUS_REQUIRED: a members-only event, the free ones are used up and Plus does not run',
  })
  @ApiResponse({
    status: 403,
    description:
      'EMAIL_NOT_VERIFIED, USER_BLOCKED, or NOT_GROUP_ADMIN for a group event',
  })
  @ApiResponse({
    status: 409,
    description:
      'GROUP_INACTIVE: the group is deactivated. CREDIT_SOURCE_CHANGED: Plus expired before publication. No free event was spent.',
  })
  async create(
    @Body() body: CreateEventDto,
    @User() user: Identity,
  ): Promise<CreatedEventResponseDto> {
    const event = await this.eventsService.createEvent(
      {
        title: body.title,
        description: body.description || null,
        activityId: body.activityId,
        localityId: body.localityId,
        lat: body.lat,
        lng: body.lng,
        address: body.address,
        startsAt: new Date(body.startsAt),
        endsAt: body.endsAt ? new Date(body.endsAt) : null,
        minParticipants: body.minParticipants,
        maxParticipants: body.maxParticipants ?? null,
        offAppCount: body.offAppCount ?? 0,
        approvalMode: body.approvalMode,
        emailOnJoin: body.emailOnJoin ?? false,
        groupId: body.groupId ?? null,
        visibility: body.visibility ?? 'public',
        priceCzk: body.priceCzk ?? null,
        level: body.level ?? null,
        // an empty „Co s sebou“ is none (#543)
        whatToBring: body.whatToBring || null,
      },
      user.id,
      new Date(),
      body.notifyPastOf,
      body.requirePlusForMembersOnly,
    );
    // the founder is the viewer: their own full name, nobody else's is in it yet
    return CreatedEventResponseDto.fromCreated(
      event,
      this.config.frontendUrl,
      await this.personNames.closeTo(user.id, [event.organizer.id]),
    );
  }

  @Get(':id/preview')
  // crawlers of Meta and Apple come from many IPs and ask again per share: the generous
  // public-read limit (600 a minute per IP), as the invite's preview (#475)
  @UseGuards(PublicReadThrottlerGuard)
  @Header('Content-Type', 'text/html; charset=utf-8')
  // shorter than the invite's hour: the occupancy changes, and so may the visibility
  @Header('Cache-Control', 'public, max-age=600')
  @ApiOperation({
    summary:
      'Link preview of an event for WhatsApp, Messenger, iMessage… (Open Graph HTML, #511)',
    description:
      'nginx sends link-preview crawlers of /akce/:id here. A public event, published or cancelled, gets its title, start, place, occupancy and photo; a link-only or members-only event, a hidden, deleted or unknown one the site’s generic preview, also 200. A person is sent on to /akce/:id?z=nahled by a meta refresh.',
  })
  @ApiProduces('text/html')
  @ApiResponse({ status: 200, description: 'The preview page' })
  @ApiResponse({ status: 429, description: 'Too many requests from one IP' })
  preview(@Param('id') id: string): Promise<string> {
    return this.eventsService.getLinkPreview(id, this.config.frontendUrl);
  }

  @Get(':id/similar')
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiOperation({
    summary:
      'Podobné akce under the detail (#351): up to 4 upcoming events of the same activity, then of the same category, nearest to this event first',
    description:
      'The same cards as the list. Public events, and for a signed-in caller also the members-only events of their groups (active membership or their own event) and none of a group that blocked them (#63). No cancelled or past events. The event itself is never in it; an empty array when there is nothing similar.',
  })
  @ApiResponse({ status: 200, type: [PublicEventResponseDto] })
  @ApiResponse({
    status: 401,
    description:
      'UNAUTHENTICATED: a members-only event and no session, as its detail',
  })
  @ApiResponse({
    status: 403,
    description:
      'MEMBERS_ONLY: a members-only event outside its group, as its detail',
  })
  @ApiResponse({ status: 404, description: 'Unknown, hidden or deleted event' })
  async similar(
    @Param('id') id: string,
    @OptionalUser() viewer: Identity | null,
  ): Promise<PublicEventResponseDto[]> {
    const events = await this.eventsService.getSimilarEvents(
      id,
      viewer?.id ?? null,
    );
    const withRoles = await this.eventsService.withViewerRoles(
      events,
      viewer?.id ?? null,
    );
    const close = await this.personNames.closeTo(
      viewer?.id ?? null,
      peopleIds(withRoles.map((event) => event.organizer)),
    );
    return withRoles.map((event) =>
      PublicEventResponseDto.fromDomain(event, close),
    );
  }

  @Get(':id/preview-image')
  @UseGuards(PublicReadThrottlerGuard)
  // For the errors: without it a cache may keep a 404 and serve it after the event is published.
  // The picture itself overrides it below.
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'The picture of an event’s link preview (JPEG 1200 × 630, N44)',
    description:
      'The event’s photo with its title, start, locality, occupancy and „Chybí N“ drawn over it, for og:image. Only for an event the preview names (public, published or cancelled).',
  })
  @ApiProduces('image/jpeg')
  @ApiResponse({ status: 200, description: 'The picture' })
  @ApiResponse({ status: 404, description: 'No such event, or not public' })
  @ApiResponse({ status: 429, description: 'Too many requests from one IP' })
  async previewImage(
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { bytes, keep } = await this.eventsService.getLinkPreviewImage(
      id,
      this.config.frontendUrl,
    );
    // Ten minutes, as the preview page: `?v=` follows what is on the card, but nothing changes the
    // address when the event stops being public, and a shared cache can't be told.
    if (keep) response.setHeader('Cache-Control', 'public, max-age=600');
    return new StreamableFile(bytes, { type: 'image/jpeg' });
  }

  // Keep below any fixed path like /events/facets, or `:id` would catch it.
  @Get(':id')
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiOperation({
    summary:
      'One event for its detail page; public, the names of participants only for those taking part',
    description:
      'Private events are returned (reachable through their link). Cancelled events are returned with their reason. ' +
      '`participants` (names) goes only to the organizer, a user with an approved place and, for a group event, ' +
      "the group's active members and admins, decided from the session (#174); everyone else gets null and the occupancy in `capacity`. " +
      'A signed-in user blocked in the event’s group gets 404, a public event included (#63).',
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({
    status: 401,
    description: 'UNAUTHENTICATED: a members-only event and no session',
  })
  @ApiResponse({
    status: 403,
    description:
      'MEMBERS_ONLY with `groupId` only: a members-only event and the caller is not an active member of its group (B-026)',
  })
  @ApiResponse({
    status: 404,
    description:
      'Unknown, hidden or deleted event; or an event of a group that blocked the caller (#63)',
  })
  async detail(
    @Param('id') id: string,
    @OptionalUser() viewer: Identity | null,
  ): Promise<EventDetailResponseDto> {
    const event = await this.eventsService.getEventDetail(
      id,
      viewer?.id ?? null,
    );
    return this.detailResponse(event, viewer?.id ?? null);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Cancel the event with a reason (B-028); only its organizer, before it starts. Never deleted.',
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({ status: 400, description: 'Missing or too long reason' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'NOT_ORGANIZER, or MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({ status: 409, description: 'EVENT_CANCELLED or EVENT_STARTED' })
  async cancel(
    @Param('id') id: string,
    @Body() body: CancelEventDto,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.cancelEvent(id, user.id, body.reason),
      user.id,
    );
  }

  @Get(':id/messages')
  @UseGuards(AuthenticatedUserGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "The organizer's messages to the participants, newest first (#176); only for those who see „Kdo jde“ (#174)",
    description:
      "Readable by the organizer, a user with an approved place and, for a group event, the group's active members and admins, " +
      'decided from the session. A cancelled event keeps its messages. `remainingToday` only for the organizer of a published event.',
  })
  @ApiResponse({ status: 200, type: EventMessagesResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'NOT_PARTICIPANT (not someone who sees „Kdo jde“), or MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({
    status: 404,
    description: 'Unknown, hidden or deleted event',
  })
  async messages(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<EventMessagesResponseDto> {
    return this.messagesResponse(
      await this.eventsService.getMessages(id, user.id),
      user.id,
    );
  }

  @Post(':id/messages')
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Write to every approved participant by e-mail and show it on the detail (B-042, #176); only the organizer of a published event, at most 10 a day',
    description:
      'The e-mail goes after the message is saved and never fails the request. Waiting, rejected and removed people ' +
      "don't get it, nor does the organizer. The limit counts the event's messages since midnight in Prague.",
  })
  @ApiResponse({ status: 201, type: EventMessageDto })
  @ApiResponse({
    status: 400,
    description: 'Missing subject or text, or too long',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      "NOT_ORGANIZER (a group's admin included), or MEMBERS_ONLY (a members-only event, the caller is not a member)",
  })
  @ApiResponse({
    status: 404,
    description: 'Unknown, hidden or deleted event',
  })
  @ApiResponse({ status: 409, description: 'EVENT_CANCELLED' })
  @ApiResponse({
    status: 429,
    description: 'MESSAGE_LIMIT: the event sent 10 today (Prague day)',
  })
  async sendMessage(
    @Param('id') id: string,
    @Body() body: CreateEventMessageDto,
    @User() user: Identity,
  ): Promise<EventMessageDto> {
    return this.messageResponse(
      await this.eventsService.sendMessage(id, user.id, {
        subject: body.subject,
        body: body.body,
      }),
      user.id,
    );
  }

  // A session is enough: who may see the list is the organizer check.
  @Get(':id/participants')
  @UseGuards(AuthenticatedUserGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "Who is in and who is waiting, for the event's management page (B-033); only its organizer",
  })
  @ApiResponse({ status: 200, type: EventParticipantsResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'NOT_ORGANIZER, or MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  async participants(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<EventParticipantsResponseDto> {
    return this.managementResponse(
      await this.eventsService.getParticipants(id, user.id),
      user.id,
    );
  }

  @Post(':id/participants/approve')
  @HttpCode(200)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Approve waiting requests (B-033, #53), all or none; only the organizer',
  })
  @ApiResponse({ status: 200, type: EventParticipantsResponseDto })
  @ApiResponse({ status: 400, description: 'Missing or invalid userIds' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'NOT_ORGANIZER, EMAIL_NOT_VERIFIED, USER_BLOCKED, or MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({
    status: 409,
    description:
      'EVENT_FULL (nothing approved), NOT_PENDING, EVENT_CANCELLED or EVENT_STARTED',
  })
  async approve(
    @Param('id') id: string,
    @Body() body: DecideRequestsDto,
    @User() user: Identity,
  ): Promise<EventParticipantsResponseDto> {
    return this.managementResponse(
      await this.eventsService.decideRequests(
        id,
        user.id,
        body.userIds,
        'approve',
      ),
      user.id,
    );
  }

  // Rejecting takes no place, so a session is enough (like cancelling).
  @Post(':id/participants/reject')
  @HttpCode(200)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Reject waiting requests (B-033, #53), all or none; only the organizer',
  })
  @ApiResponse({ status: 200, type: EventParticipantsResponseDto })
  @ApiResponse({ status: 400, description: 'Missing or invalid userIds' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'NOT_ORGANIZER, or MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({
    status: 409,
    description: 'NOT_PENDING, EVENT_CANCELLED or EVENT_STARTED',
  })
  async reject(
    @Param('id') id: string,
    @Body() body: DecideRequestsDto,
    @User() user: Identity,
  ): Promise<EventParticipantsResponseDto> {
    return this.managementResponse(
      await this.eventsService.decideRequests(
        id,
        user.id,
        body.userIds,
        'reject',
      ),
      user.id,
    );
  }

  // Like rejecting: it takes no place, so a session is enough.
  @Post(':id/participants/:userId/remove')
  @HttpCode(200)
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Remove a participant before the start (B-033, #60); the place is free again and they cannot join this event any more. Only who manages the event',
  })
  @ApiResponse({ status: 200, type: EventParticipantsResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'NOT_ORGANIZER, or MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({
    status: 409,
    description:
      'NOT_APPROVED, CANNOT_REMOVE (the organizer or oneself), EVENT_CANCELLED, EVENT_UNAVAILABLE or EVENT_STARTED',
  })
  async removeParticipant(
    @Param('id') id: string,
    @Param('userId') participantId: string,
    @User() user: Identity,
  ): Promise<EventParticipantsResponseDto> {
    return this.managementResponse(
      await this.eventsService.removeParticipant(id, user.id, participantId),
      user.id,
    );
  }

  @Post(':id/participation')
  @HttpCode(200)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Join the event (B-031): at once without approval, and the organizer always; with approval a request with an optional message for the organizer (#175). Asking again while a request waits changes nothing (409 ALREADY_JOINED): the message is not replaced',
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'Invalid body: the message is not text or has more than 500 characters',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'EMAIL_NOT_VERIFIED, USER_BLOCKED, or MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({
    status: 409,
    description:
      'EVENT_FULL, ALREADY_JOINED, EVENT_STARTED, EVENT_CANCELLED or PARTICIPATION_REFUSED',
  })
  async join(
    @Param('id') id: string,
    @Body() body: RequestMessageDto,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.join(id, user.id, body.message ?? null),
      user.id,
    );
  }

  @Post(':id/waitlist')
  @HttpCode(200)
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Wait for a place on a full event (PO-08, #547): not a participation, it takes no place. When one frees up, who waits longest gets it; with approval, or less than 24 hours before the start, everyone waiting is told instead. Waiting again changes nothing',
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'EMAIL_NOT_VERIFIED, USER_BLOCKED, or MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({
    status: 409,
    description:
      'NOT_FULL (join instead), ORGANIZER_WAITLIST, ALREADY_JOINED, EVENT_STARTED, EVENT_CANCELLED, EVENT_UNAVAILABLE or PARTICIPATION_REFUSED',
  })
  async joinWaitlist(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.joinWaitlist(id, user.id),
      user.id,
    );
  }

  // Like leaving, only a session: nobody has to stay on a waitlist.
  @Delete(':id/waitlist')
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Stop waiting for a place (PO-08, #547); nothing happens when the user was not waiting',
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  async leaveWaitlist(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.leaveWaitlist(id, user.id),
      user.id,
    );
  }

  // Leaving needs only a session: someone who lost the verified state or got
  // blocked must still be able to free their place.
  @Delete(':id/participation')
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Leave the event or withdraw a request, before it starts; the place is free again',
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({ status: 409, description: 'NOT_JOINED or EVENT_STARTED' })
  async leave(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.leave(id, user.id),
      user.id,
    );
  }

  // A bookmark, not a place (PO-07, #546): a session is enough, like leaving.
  @Put(':id/saved')
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Save the event for later (PO-07, #546): listed in Moje › Uložené, takes no place, is not counted anywhere and the organizer does not see it. Saving again changes nothing',
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({
    status: 409,
    description: 'EVENT_CANCELLED or EVENT_OVER: nothing to save it for',
  })
  async save(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.saveEvent(id, user.id),
      user.id,
    );
  }

  @Delete(':id/saved')
  @UseGuards(AuthenticatedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Remove the event from saved ones (#546); one that was not saved is fine too',
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'MEMBERS_ONLY: the bookmark is gone, but the caller no longer sees the event',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  async unsave(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.unsaveEvent(id, user.id),
      user.id,
    );
  }

  @Patch(':id')
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "Change the event (B-028); only its organizer (a group's admins, the superadmin #308), before it starts. Not the activity nor the way of joining.",
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'Invalid field, max below min or below the approved, a start in the past, or the event already started',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'NOT_ORGANIZER, EMAIL_NOT_VERIFIED, USER_BLOCKED, or MEMBERS_ONLY (a members-only event, the caller is not a member)',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({
    status: 409,
    description:
      'EVENT_CANCELLED, EVENT_HIDDEN (deactivated, #308), or EVENT_CHANGED_MEANWHILE (saved by someone else since `expectedUpdatedAt`, QA-A266)',
  })
  async update(
    @Param('id') id: string,
    @Body() { expectedUpdatedAt, ...body }: UpdateEventDto,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.updateEvent(
        id,
        user.id,
        {
          ...body,
          // an emptied description is no description
          description:
            body.description === undefined
              ? undefined
              : body.description || null,
          // likewise an emptied „Co s sebou“ (#543); null clears it
          whatToBring:
            body.whatToBring === undefined
              ? undefined
              : body.whatToBring || null,
          startsAt: body.startsAt ? new Date(body.startsAt) : undefined,
          // null clears the end, a missing field keeps it
          endsAt:
            body.endsAt === undefined
              ? undefined
              : body.endsAt === null
                ? null
                : new Date(body.endsAt),
        },
        new Date(),
        expectedUpdatedAt ? new Date(expectedUpdatedAt) : undefined,
      ),
      user.id,
    );
  }

  @Put(':id/image')
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  // guards run first: no file from someone signed out or unverified is read;
  // whether the user manages the event the service decides after the upload
  @ImageUpload()
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "Upload the event's own image (#77), replacing the previous one; only who may edit the event (its organizer, a group's admins, the superadmin #308), before it starts",
    description:
      "JPEG, PNG or WebP by the file's content, at most 5 MB. The detail then has `imageKey`; the image is at GET /api/images/{imageKey}.",
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({
    status: 400,
    description:
      'No file, not JPEG/PNG/WebP, or the event already started (Czech message)',
  })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'NOT_ORGANIZER, EMAIL_NOT_VERIFIED, USER_BLOCKED, or MEMBERS_ONLY',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({
    status: 409,
    description: 'EVENT_CANCELLED, or EVENT_HIDDEN (deactivated, #308)',
  })
  async setImage(
    @Param('id') id: string,
    @UploadedFile() file: UploadedImageFile | undefined,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.setEventImage(id, user.id, uploadedBytes(file)),
      user.id,
    );
  }

  @Delete(':id/image')
  @UseGuards(VerifiedUserGuard, WriteThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      "Remove the event's own image (#77): the activity's photo shows again; only its organizer, before it starts",
  })
  @ApiResponse({ status: 200, type: EventDetailResponseDto })
  @ApiResponse({ status: 400, description: 'The event already started' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @ApiResponse({
    status: 403,
    description:
      'NOT_ORGANIZER, EMAIL_NOT_VERIFIED, USER_BLOCKED, or MEMBERS_ONLY',
  })
  @ApiResponse({ status: 404, description: 'No such event for this user' })
  @ApiResponse({ status: 409, description: 'EVENT_CANCELLED' })
  async removeImage(
    @Param('id') id: string,
    @User() user: Identity,
  ): Promise<EventDetailResponseDto> {
    return this.detailResponse(
      await this.eventsService.setEventImage(id, user.id, null),
      user.id,
    );
  }
}
