import { toPublicEventFilters } from '@/modules/event/controllers/dto/list-events.query.dto';
import { PublicEventResponseDto } from '@/modules/event/controllers/dto/public-event.response.dto';
import {
  decodeCursor,
  NEXT_CURSOR_HEADER,
} from '@/modules/event/domain/event-cursor';
import { HomeService } from '@/modules/home/services/home.service';
import { peopleIds } from '@/modules/person/domain/person-name';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { OptionalUser } from '@/shared/auth/decorators/optional-user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { OptionalUserGuard } from '@/shared/auth/guards/optional-user.guard';
import { PublicReadThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Controller,
  Get,
  Query,
  Res,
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
import type { Response } from 'express';
import { HomeEventsQueryDto } from './dto/home-events.query.dto';
import { HomeQueryDto } from './dto/home.query.dto';
import { HomeResponseDto } from './dto/home.response.dto';

// Public on purpose: the landing page is for visitors too (US-01); a session
// only changes which sections come back.
@ApiTags('home')
@Controller('home')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class HomeController {
  constructor(
    private readonly homeService: HomeService,
    private readonly personNames: PersonNameService,
  ) {}

  @Get()
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Sections of the landing page (#182), chosen and ordered by the server; public, more for a signed-in user',
    description:
      'Only upcoming, published, public events that are not full. An event is only in the first section it belongs to ' +
      '(the highlight panel is the first). A signed-in user gets no events they organize, already joined or asked to join, or were rejected or removed from, ' +
      'none of a group that blocked them (#63), no groups they are in, and `interests` instead of `popular`; a visitor the other way round. ' +
      '`interests`: activities from the profile and of past events the user took part in, otherwise a random pick. ' +
      '`wellRated`: an organizer, or a group for its events, with an average of at least 4.5 from at least 3 ratings; one event per organizer. ' +
      'With a locality, topped events (#69) go first in each section they are in; all of Czechia and the nearest events of an empty locality keep their own order. ' +
      '`groups`: active public and closed groups of the locality with an upcoming event, the soonest next event first. ' +
      'Events carry what GET /events returns, groups what GET /groups returns, nothing more about people.',
  })
  @ApiResponse({ status: 200, type: HomeResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid or unknown localityId' })
  async home(
    @Query() query: HomeQueryDto,
    @OptionalUser() viewer: Identity | null,
  ): Promise<HomeResponseDto> {
    const home = await this.homeService.getHome(
      { localityId: query.localityId, wholeCountry: query.wholeCountry },
      viewer?.id ?? null,
    );
    // #346: whose full name the viewer sees among the organizers
    const close = await this.personNames.closeTo(
      viewer?.id ?? null,
      peopleIds(
        home.sections.flatMap((section) =>
          section.key === 'groups'
            ? []
            : section.events.map((event) => event.organizer),
        ),
      ),
    );
    return HomeResponseDto.fromDomain(home, close);
  }

  @Get('events')
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiCookieAuth()
  @ApiOperation({
    summary:
      'Events of a quick pick on /akce (#250): the filters and order of GET /events plus personal parts decided from the session',
    description:
      'The same rules as the landing page sections: `interests`, `wellRated` and `notJoined` as there. ' +
      'For a visitor `interests` and `notJoined` keep everything; a signed-in user gets none of a group that blocked them (#63). At most `limit` (200) after all filters. ' +
      'With `wellRated` each event carries `organizerRating`, the summary that put it in the pick (PO-04, #532).',
  })
  @ApiResponse({ status: 200, type: [PublicEventResponseDto] })
  @ApiResponse({ status: 400, description: 'Invalid filter' })
  async events(
    @Query() query: HomeEventsQueryDto,
    @OptionalUser() viewer: Identity | null,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PublicEventResponseDto[]> {
    const { events, nextCursor } = await this.homeService.getPickedEvents(
      toPublicEventFilters(query),
      {
        sort: query.sort,
        limit: query.limit,
        after: query.after ? decodeCursor(query.after) : undefined,
      },
      {
        interests: query.interests,
        wellRated: query.wellRated,
        notJoined: query.notJoined,
      },
      viewer?.id ?? null,
    );
    if (nextCursor) response.setHeader(NEXT_CURSOR_HEADER, nextCursor);
    // #346: whose full name the viewer sees among the organizers
    const close = await this.personNames.closeTo(
      viewer?.id ?? null,
      peopleIds(events.map((event) => event.organizer)),
    );
    return events.map((event) =>
      PublicEventResponseDto.fromDomain(event, close),
    );
  }
}
