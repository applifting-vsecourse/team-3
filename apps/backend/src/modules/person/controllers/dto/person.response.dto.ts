import type { Person } from '@/modules/person/domain/person-name';
import { ApiProperty } from '@nestjs/swagger';

/** #346: another person in a response: the nickname always, the full name only to the close. */
export class PersonResponseDto implements Person {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'What everyone sees (#346)' })
  nickname!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'First name and surname (#346), only for the viewer themselves, their friends, who manages an event they applied to and an admin of their group; null for anyone else',
  })
  fullName!: string | null;
}
