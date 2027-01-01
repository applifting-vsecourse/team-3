import { PublicEvent } from '@/modules/event/domain/event';
import {
  VIEWER_ROLES,
  type ViewerRole,
} from '@/modules/event/domain/event-viewer';
import { PersonResponseDto } from '@/modules/person/controllers/dto/person.response.dto';
import { toPerson } from '@/modules/person/domain/person-name';
import { ApiProperty } from '@nestjs/swagger';

class EventRatingDto {
  @ApiProperty({ type: Number, nullable: true, example: 4.5 })
  average!: number | null;

  @ApiProperty({ example: 3 })
  count!: number;
}

class EventCategoryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'hry' })
  slug!: string;

  @ApiProperty({ example: 'Hry' })
  name!: string;

  @ApiProperty({
    description: 'Icon name of the category (Figma: Activity tile)',
  })
  icon!: string;
}

class EventActivityDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'deskove-hry' })
  slug!: string;

  @ApiProperty({ example: 'Deskové hry' })
  name!: string;

  @ApiProperty({ type: EventCategoryDto })
  category!: EventCategoryDto;
}

class EventLocalityDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'praha-8' })
  slug!: string;

  @ApiProperty({ example: 'Praha 8' })
  name!: string;
}

class EventGroupDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;
}

export class PublicEventResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Deskovky po práci v Karlíně' })
  title!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  startsAt!: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endsAt!: Date | null;

  @ApiProperty({ example: 'Herna Karlín, Křižíkova 52, Praha 8' })
  address!: string;

  @ApiProperty({ example: 50.0928 })
  lat!: number;

  @ApiProperty({ example: 14.4508 })
  lng!: number;

  @ApiProperty({ type: EventActivityDto })
  activity!: EventActivityDto;

  @ApiProperty({ type: EventLocalityDto })
  locality!: EventLocalityDto;

  @ApiProperty({
    type: PersonResponseDto,
    description:
      'The founder: the nickname, the full name only to the close (#346)',
  })
  organizer!: PersonResponseDto;

  @ApiProperty({
    type: EventGroupDto,
    nullable: true,
    description: 'Set for a group event; the group is shown as the organizer',
  })
  group!: EventGroupDto | null;

  @ApiProperty({ example: 3 })
  minParticipants!: number;

  @ApiProperty({
    type: Number,
    example: 6,
    nullable: true,
    description: 'null: no maximum',
  })
  maxParticipants!: number | null;

  @ApiProperty({
    enum: ['open', 'approval'],
    description: '`approval`: joining is a request the organizer approves',
  })
  approvalMode!: 'open' | 'approval';

  @ApiProperty({
    example: 2,
    description: 'Approved participations – the people on the list',
  })
  approvedCount!: number;

  @ApiProperty({
    example: 0,
    minimum: 0,
    description:
      'People going outside the app (#556), entered by the organizer; they count to min and max',
  })
  offAppCount!: number;

  @ApiProperty({
    example: 1,
    description: 'People still needed to reach min, the off-app ones counted',
  })
  missingToMin!: number;

  @ApiProperty({
    type: Number,
    example: 4,
    nullable: true,
    description: 'null: no maximum, never full',
  })
  freeSpots!: number | null;

  @ApiProperty()
  isFull!: boolean;

  @ApiProperty({
    description:
      'Topped (#69): published, topped until a moment ahead and not started yet. The card says „Topováno“; in a list with a place (localityId, radiusKm or bbox) and on the home page of a locality it comes first.',
  })
  isPromoted!: boolean;

  @ApiProperty({
    description:
      'Promoted to the signed-in viewer (#104): only in the interests and nearby sections of GET /home, for an event of their interests within 25 km of their home locality; the card says „Promováno“. Elsewhere false.',
  })
  isRecommended!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Kolem 8 km po Letné a Stromovce, tempo pohodové…',
    description:
      'The start of the description, at most 160 characters cut at a word (the map preview); null without one',
  })
  summary!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 1.3,
    description:
      'Km from the point given by lat and lng (the chosen locality, #57), one decimal; null without one',
  })
  distanceKm!: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    format: 'uuid',
    description:
      "The organizer's own image (#77), at GET /api/images/{imageKey}; null = show the activity's photo",
  })
  imageKey!: string | null;

  @ApiProperty({
    type: EventRatingDto,
    nullable: true,
    description:
      'Past events only – GET /events?past=true (Proběhlé, #61) and the past section of GET /groups/{groupId}/events (#98): the average rating of the event, null average without ratings; otherwise null',
  })
  rating!: EventRatingDto | null;

  @ApiProperty({
    description:
      "members: only the group's members see it and join it (B-055); every card says so (QA-13)",
  })
  membersOnly!: boolean;

  @ApiProperty({
    description:
      'private: only through its link (B-020), never in the lists; Moje › Pořádám offers no topping or promotion then (review #599)',
  })
  isPrivate!: boolean;

  @ApiProperty({
    enum: VIEWER_ROLES,
    nullable: true,
    description:
      "The signed-in viewer's own role (QA-06), apart from the occupancy: organizer, an approved place, a waiting request. " +
      "Null for a visitor and for anyone without one; set by the lists that read the session (GET /events, /home/events, a group's events).",
  })
  viewerRole!: ViewerRole | null;

  @ApiProperty({
    type: EventRatingDto,
    nullable: true,
    description:
      "„Od dobře hodnocených“ only (PO-04, #532) — GET /home/events?wellRated=true and the wellRated section of GET /home: the rating that put the event in the pick, the group's for a group event, otherwise the organizer's; otherwise null",
  })
  organizerRating!: EventRatingDto | null;

  /**
   * `close`: whose full name the viewer sees (#346, PersonNameService.closeTo); required, so
   * no response names the organizer without deciding it.
   */
  static fromDomain(
    event: PublicEvent,
    close: ReadonlySet<string>,
  ): PublicEventResponseDto {
    return {
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      address: event.address,
      lat: event.lat,
      lng: event.lng,
      // the keywords are for the search only
      activity: {
        id: event.activity.id,
        slug: event.activity.slug,
        name: event.activity.name,
        category: event.activity.category,
      },
      locality: event.locality,
      organizer: toPerson(event.organizer, close),
      group: event.group,
      minParticipants: event.minParticipants,
      maxParticipants: event.maxParticipants,
      approvalMode: event.approvalMode,
      approvedCount: event.capacity.approvedCount,
      offAppCount: event.capacity.offAppCount,
      missingToMin: event.capacity.missingToMin,
      freeSpots: event.capacity.freeSpots,
      isFull: event.capacity.isFull,
      isPromoted: event.isPromoted,
      isRecommended: event.isRecommended ?? false,
      summary: event.summary,
      distanceKm: event.distanceKm,
      rating: event.rating ?? null,
      organizerRating: event.organizerRating ?? null,
      imageKey: event.imageKey,
      membersOnly: event.membersOnly ?? false,
      isPrivate: event.isPrivate ?? false,
      viewerRole: event.viewerRole ?? null,
    };
  }
}
