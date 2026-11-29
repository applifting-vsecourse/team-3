import { NextEvent } from '@/modules/event/domain/next-event';
import { ApiProperty } from '@nestjs/swagger';

/** „Příště“ (#548, PO-15): the next date after an event the user attended. */
export class NextEventResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Deskovky v Karlíně' })
  title!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  startsAt!: Date;

  static fromDomain(
    event: NextEvent | null | undefined,
  ): NextEventResponseDto | null {
    if (!event) return null;
    return {
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
    };
  }
}
