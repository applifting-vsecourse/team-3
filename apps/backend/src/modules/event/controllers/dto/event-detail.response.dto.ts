import {
  EVENT_LEVELS,
  EventDetailView,
  EventLevel,
} from '@/modules/event/domain/event';
import { PersonResponseDto } from '@/modules/person/controllers/dto/person.response.dto';
import { toPerson } from '@/modules/person/domain/person-name';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NextEventResponseDto } from './next-event.response.dto';
import { PublicEventResponseDto } from './public-event.response.dto';

/** An approved participant (#174): `id` leads to `GET /api/users/:userId` (#289). */
export class EventParticipantDto extends PersonResponseDto {}

export class EventDetailResponseDto extends PublicEventResponseDto {
  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({
    enum: ['open', 'approval'],
    description: 'open: joining is immediate; approval: the organizer approves',
  })
  approvalMode!: 'open' | 'approval';

  @ApiProperty({
    type: Boolean,
    nullable: true,
    description:
      'Whether the organizer gets an e-mail for each sign-up to the open event (#86); only for the organizer, null for anyone else (a fellow group admin too)',
  })
  emailOnJoin!: boolean | null;

  @ApiProperty({
    enum: ['public', 'private', 'members'],
    description:
      "private: reachable through its link only; members: only the group's members (B-055)",
  })
  visibility!: 'public' | 'private' | 'members';

  @ApiProperty({
    enum: ['published', 'cancelled', 'hidden'],
    description:
      'hidden: deactivated by the superadmin (#308); only the superadmin gets it, everyone else 404',
  })
  status!: 'published' | 'cancelled' | 'hidden';

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Set when the event is cancelled',
  })
  cancelReason!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'CZK per person (#543); 0 = free, null = not given (show nothing, never „free“)',
  })
  priceCzk!: number | null;

  @ApiProperty({
    enum: EVENT_LEVELS,
    nullable: true,
    description: 'Who the event is for (#543); null = not given',
  })
  level!: EventLevel | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: '„Co s sebou“ (#543); null = not given',
  })
  whatToBring!: string | null;

  @ApiProperty({
    type: [EventParticipantDto],
    nullable: true,
    description:
      "Approved participants, only for the organizer, an approved participant and, for a group event, the group's active members and admins (#174); null for anyone else (a visitor, a waiting applicant, someone who left or was removed), who sees only `capacity`",
  })
  participants!: EventParticipantDto[] | null;

  @ApiProperty({
    enum: ['pending', 'approved', 'rejected', 'removed'],
    nullable: true,
    description:
      "The signed-in user's own participation; null for a visitor or someone not in",
  })
  myParticipation!: 'pending' | 'approved' | 'rejected' | 'removed' | null;

  @ApiProperty({
    description:
      'Whether the signed-in user waits for a place on the full event (PO-08, #547); not a participation, it counts nowhere. False for a visitor',
  })
  isOnWaitlist!: boolean;

  @ApiProperty({
    description:
      'Whether the request came with a valid session. The app uses it to spot an expired session: participants is null for many signed-in users too (#174).',
  })
  viewerSignedIn!: boolean;

  @ApiProperty({
    description:
      "Whether the signed-in user manages the event: its organizer or, for a group event, any of the group's admins (B-055)",
  })
  canManage!: boolean;

  @ApiProperty({
    description:
      'Whether the signed-in user may edit the event: whoever manages it, and the superadmin (#308). The same rules apply: not cancelled, not started.',
  })
  canEdit!: boolean;

  @ApiProperty({
    description:
      'Whether the signed-in user is the superadmin, who may deactivate and restore the event (#308)',
  })
  canModerate!: boolean;

  @ApiProperty({
    description:
      'Its people already heard of a next event („Dát vědět lidem z minula“, QA-A062): only once per event. Only for who manages a past event, false for anyone else.',
  })
  hasNotifiedPast!: boolean;

  @ApiProperty({
    description:
      'The superadmin deactivated its group too: restoring the event alone is 409 EVENT_GROUP_HIDDEN, restoring the group brings it back (#71). False for anyone but the superadmin',
  })
  hiddenWithGroup!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Why the superadmin deactivated the event (#308); only for the superadmin on a hidden event, null for anyone else',
  })
  hiddenReason!: string | null;

  @ApiProperty({
    description:
      'Whether the signed-in user saved the event for later (PO-07, #546): a bookmark, no place; false for a visitor',
  })
  saved!: boolean;

  @ApiProperty({
    type: NextEventResponseDto,
    nullable: true,
    description:
      '„Příště“ (#548): the next upcoming published event of the same group (a group event) or organizer, the same activity first, that the user may see; only for an approved participant of an event that is over, not its organizer. Null otherwise or when there is none.',
  })
  nextEvent!: NextEventResponseDto | null;

  @ApiProperty({
    type: Date,
    nullable: true,
    description:
      "Until when the topping runs; only for the event's organizer, null for anyone else or when none runs",
  })
  promotedUntil!: Date | null;

  @ApiProperty({
    type: Date,
    nullable: true,
    description:
      "Until when the promotion runs; only for the event's organizer, null for anyone else or when none runs",
  })
  recommendedUntil!: Date | null;

  @ApiProperty({
    description:
      "People got the running promotion's upozornění, so cancelling the event won't give it back; only for the event's organizer, false for anyone else or when none runs",
  })
  hasPromotionReachedPeople!: boolean;

  @ApiPropertyOptional({
    description:
      'When it was last saved; the edit form sends it back as expectedUpdatedAt (QA-A266)',
  })
  updatedAt?: Date;

  /** `close`: whose full name the viewer sees (#346): the organizer's and the participants'. */
  static fromDomain(
    event: EventDetailView,
    close: ReadonlySet<string>,
  ): EventDetailResponseDto {
    if (event.status === 'deleted') {
      // the service answers 404 for it; this guards the response shape
      throw new Error(`Event ${event.id} is ${event.status}`);
    }
    return {
      ...PublicEventResponseDto.fromDomain(event, close),
      description: event.description,
      approvalMode: event.approvalMode,
      // the organizer's own setting, already null for anyone else (getEventDetail)
      emailOnJoin: event.emailOnJoin,
      visibility: event.visibility,
      status: event.status,
      cancelReason: event.cancelReason,
      priceCzk: event.priceCzk,
      level: event.level,
      whatToBring: event.whatToBring,
      participants:
        event.participants?.map((person) => toPerson(person, close)) ?? null,
      myParticipation: event.myParticipation,
      isOnWaitlist: event.isOnWaitlist,
      viewerSignedIn: event.viewerSignedIn,
      canManage: event.canManage,
      canEdit: event.canEdit,
      canModerate: event.canModerate,
      hasNotifiedPast: event.hasNotifiedPast,
      hiddenReason: event.hiddenReason,
      hiddenWithGroup: event.hiddenWithGroup,
      saved: event.saved,
      nextEvent: NextEventResponseDto.fromDomain(event.nextEvent),
      // already null for anyone but the organizer (getEventDetail)
      promotedUntil: event.promotedUntil ?? null,
      recommendedUntil: event.recommendedUntil ?? null,
      hasPromotionReachedPeople: event.hasPromotionReachedPeople ?? false,
      updatedAt: event.updatedAt,
    };
  }
}
