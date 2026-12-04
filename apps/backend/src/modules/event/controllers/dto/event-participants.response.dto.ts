import { EventManagementView } from '@/modules/event/domain/event';
import { PersonResponseDto } from '@/modules/person/controllers/dto/person.response.dto';
import { toPerson } from '@/modules/person/domain/person-name';
import { ApiProperty } from '@nestjs/swagger';
import { EventParticipantDto } from './event-detail.response.dto';

/** A waiting request: the applicant (`id` for `GET /api/users/:userId`, #289) with its message. */
class EventRequestDto extends PersonResponseDto {
  @ApiProperty({ type: String, format: 'date-time' })
  requestedAt!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "The applicant's message to the organizer (#175)",
    example: 'Brass jsem hrála dvakrát, ráda si dám znovu.',
  })
  message!: string | null;
}

/** Who is in and who is waiting, for the organizer's management page (B-033, #43, #53). */
export class EventParticipantsResponseDto {
  @ApiProperty({
    type: [EventParticipantDto],
    description: 'Approved participants in the order they got their place',
  })
  participants!: EventParticipantDto[];

  @ApiProperty({
    type: [EventRequestDto],
    description:
      'Requests waiting for the organizer (approval events), oldest first',
  })
  requests!: EventRequestDto[];

  /** `close`: whose full name the viewer sees (#346); who manages the event sees all of them. */
  static fromDomain(
    view: EventManagementView,
    close: ReadonlySet<string>,
  ): EventParticipantsResponseDto {
    return {
      participants: view.participants.map((person) => toPerson(person, close)),
      requests: view.requests.map((request) => ({
        ...toPerson(request, close),
        requestedAt: request.requestedAt.toISOString(),
        message: request.message,
      })),
    };
  }
}
