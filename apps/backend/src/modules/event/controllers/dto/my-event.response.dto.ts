import { MyEvent } from '@/modules/event/domain/event';
import { ApiProperty } from '@nestjs/swagger';
import { NextEventResponseDto } from './next-event.response.dto';
import { PublicEventResponseDto } from './public-event.response.dto';

/** An event in „Moje akce“ (B-035): the list's event and the user's place in it. */
export class MyEventResponseDto extends PublicEventResponseDto {
  @ApiProperty({ enum: ['published', 'cancelled'] })
  status!: 'published' | 'cancelled';

  @ApiProperty({
    enum: ['approved', 'pending'],
    nullable: true,
    description:
      "The user's place: approved, or a request waiting for the organizer; null when the organizer didn't join their own event",
  })
  myParticipation!: 'approved' | 'pending' | null;

  @ApiProperty({
    description:
      'I wait for a place on the full event (PO-08, #547); only under `attending`, false elsewhere',
  })
  isOnWaitlist!: boolean;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 2,
    description:
      'Requests waiting for approval; only under tab=organizing, null otherwise',
  })
  pendingRequests!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: 5,
    description:
      'The stars I gave the event (#66), null while I have not rated it or moderation deleted the rating; shown under tab=past (#367)',
  })
  myEventStars!: number | null;

  @ApiProperty({
    description:
      'My rating was deleted by moderation: it can only be restored, not given again (RATING_DELETED); false outside tab=past (#367)',
  })
  myRatingDeleted!: boolean;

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

  static fromDomain(
    event: MyEvent,
    close: ReadonlySet<string>,
  ): MyEventResponseDto {
    return {
      ...PublicEventResponseDto.fromDomain(event, close),
      status: event.status,
      myParticipation: event.myParticipation,
      isOnWaitlist: event.isOnWaitlist,
      pendingRequests: event.pendingRequests,
      myEventStars: event.myEventStars,
      myRatingDeleted: event.myRatingDeleted,
      nextEvent: NextEventResponseDto.fromDomain(event.nextEvent),
      promotedUntil: event.promotedUntil ?? null,
      recommendedUntil: event.recommendedUntil ?? null,
    };
  }
}
