import { EventsService } from '@/modules/event/services/events.service';
import { peopleIds } from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { OptionalUser } from '@/shared/auth/decorators/optional-user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { OptionalUserGuard } from '@/shared/auth/guards/optional-user.guard';
import { PublicReadThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GroupEventsResponseDto } from './dto/group-events.response.dto';

// Public like the group's page (B-052); the session only adds members-only events.
@ApiTags('events')
@Controller('groups/:groupId/events')
export class GroupEventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly personNames: PersonNameService,
  ) {}

  @Get()
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiOperation({
    summary:
      "A group's upcoming and past events for its page (B-055), at most 50 each",
    description:
      "Members-only events only for the group's active members and admins, decided from the session. A user the group blocked gets both lists empty (#63). Cancelled events are not listed.",
  })
  @ApiResponse({ status: 200, type: GroupEventsResponseDto })
  @ApiResponse({ status: 404, description: 'Skupina neexistuje' })
  async list(
    @Param('groupId') groupId: string,
    @OptionalUser() viewer: Identity | null,
  ): Promise<GroupEventsResponseDto> {
    const events = await this.eventsService.getGroupEvents(
      groupId,
      viewer?.id ?? null,
    );
    // #346: whose full name the viewer sees among the organizers
    const close = await this.personNames.closeTo(
      viewer?.id ?? null,
      peopleIds([...events.upcoming, ...events.past].map((e) => e.organizer)),
    );
    return GroupEventsResponseDto.fromDomain(events, close);
  }
}
