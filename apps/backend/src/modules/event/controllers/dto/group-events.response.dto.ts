import { GroupEvent, GroupEvents } from '@/modules/event/domain/event';
import { ApiProperty } from '@nestjs/swagger';
import { PublicEventResponseDto } from './public-event.response.dto';

/** An event on its group's page (B-055). */
export class GroupEventResponseDto extends PublicEventResponseDto {
  @ApiProperty({
    enum: ['public', 'members'],
    description: "members: only the group's members see it and join it",
  })
  visibility!: 'public' | 'members';

  static fromDomain(
    event: GroupEvent,
    close: ReadonlySet<string>,
  ): GroupEventResponseDto {
    return {
      ...PublicEventResponseDto.fromDomain(event, close),
      visibility: event.visibility,
    };
  }
}

export class GroupEventsResponseDto {
  @ApiProperty({
    type: [GroupEventResponseDto],
    description:
      'Published events that are not over yet – also one going on right now – soonest first (#272)',
  })
  upcoming!: GroupEventResponseDto[];

  @ApiProperty({
    type: [GroupEventResponseDto],
    description:
      'Published events that are over – after their end, without one after the Prague day they start on (#272) – the latest first',
  })
  past!: GroupEventResponseDto[];

  @ApiProperty({
    description:
      'Upcoming members-only events the viewer may not see, only how many (QA-A469); 0 for a member',
  })
  membersOnlyUpcoming!: number;

  static fromDomain(
    events: GroupEvents,
    close: ReadonlySet<string>,
  ): GroupEventsResponseDto {
    const toDto = (event: GroupEvent): GroupEventResponseDto =>
      GroupEventResponseDto.fromDomain(event, close);
    return {
      upcoming: events.upcoming.map(toDto),
      past: events.past.map(toDto),
      membersOnlyUpcoming: events.membersOnlyUpcoming,
    };
  }
}
