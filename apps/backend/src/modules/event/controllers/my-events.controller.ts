import { EventsService } from '@/modules/event/services/events.service';
import { peopleIds } from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AuthenticatedUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import {
  Controller,
  Get,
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
import { MyEventResponseDto } from './dto/my-event.response.dto';
import { MyEventsQueryDto } from './dto/my-events.query.dto';

// A session is enough: an unverified user still sees where they signed up.
@ApiTags('events')
@Controller('me/events')
@UseGuards(AuthenticatedUserGuard)
@ApiCookieAuth()
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class MyEventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly personNames: PersonNameService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'Moje akce (B-035): events I attend or organize, upcoming soonest first, past latest first',
    description:
      'attending: approved places and requests waiting for approval; organizing: events I created and the events of the groups I am an admin of (B-055); groups: published events of the groups I am a member of that I can still ask to join – no place, no request, not rejected or removed (#304); past: events that are over where I had an approved place or that I ran (#367, PO 26. 11.). Cancelled events stay with status cancelled under attending, organizing and past. saved: events I saved for later (PO-07, #546) that I may still see – the published ones still ahead soonest first, then past and cancelled ones latest first (#80).',
  })
  @ApiResponse({ status: 200, type: [MyEventResponseDto] })
  @ApiResponse({ status: 400, description: 'Missing or unknown tab' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  async list(
    @Query() query: MyEventsQueryDto,
    @User() user: Identity,
  ): Promise<MyEventResponseDto[]> {
    const events = await this.eventsService.getMyEvents(user.id, query.tab);
    // #346: whose full name I see among the organizers
    const close = await this.personNames.closeTo(
      user.id,
      peopleIds(events.map((event) => event.organizer)),
    );
    return events.map((event) => MyEventResponseDto.fromDomain(event, close));
  }

  @Get('saved-ids')
  @ApiOperation({
    summary: 'Uložené (#80): the ids of the events I saved',
    description:
      'Every event I saved for later, whatever happened to it since: the cards in the lists light their bookmark from these, so the lists themselves need not say it.',
  })
  @ApiResponse({ status: 200, type: [String] })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  async savedIds(@User() user: Identity): Promise<string[]> {
    return this.eventsService.getSavedEventIds(user.id);
  }
}
