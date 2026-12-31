import { PersonResponseDto } from '@/modules/person/controllers/dto/person.response.dto';
import {
  RECAP_PERSONAS,
  type RecapActivity,
  type RecapNumbers,
  type RecapOrganizing,
  type RecapPersona,
} from '@/modules/recap/domain/recap';
import type {
  Recap,
  RecapMissed,
  RecapNext,
} from '@/modules/recap/services/recap.service';
import { ApiProperty } from '@nestjs/swagger';

export class RecapPeriodsResponseDto {
  @ApiProperty({
    type: [String],
    example: ['2026-11', '2026-10'],
    description: 'Ended months I was already here for, the latest first',
  })
  months!: string[];
  @ApiProperty({
    type: [String],
    example: ['2026'],
    description: 'Ended years',
  })
  years!: string[];
}

class RecapCategoryDto {
  @ApiProperty({ example: 'tymove-sporty' }) slug!: string;
  @ApiProperty({ example: 'ball' }) icon!: string;
}

class RecapActivityDto implements RecapActivity {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'florbal' }) slug!: string;
  @ApiProperty({ example: 'Florbal' }) name!: string;
  @ApiProperty({ type: RecapCategoryDto }) category!: RecapCategoryDto;
}

class RecapNumbersDto implements RecapNumbers {
  @ApiProperty({ example: 5 }) events!: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 9,
    description: 'Of the events that say when they end; null when none does',
  })
  hours!: number | null;
  @ApiProperty({ example: 2, description: 'Different ones' })
  activities!: number;
}

class RecapActivityCountDto {
  @ApiProperty({ type: RecapActivityDto }) activity!: RecapActivityDto;
  @ApiProperty({ example: 3 }) count!: number;
}

class RecapFriendDto {
  @ApiProperty({ type: PersonResponseDto }) person!: PersonResponseDto;
  @ApiProperty({ description: 'How many events we were both at' })
  together!: number;
}

class RecapCrewDto {
  @ApiProperty({
    type: [RecapFriendDto],
    description: 'At most 3 and only my friends, the most frequent first',
  })
  friends!: RecapFriendDto[];
  @ApiProperty({ description: 'Everyone else I met; never who' })
  others!: number;
  @ApiProperty({ description: 'Of all of them, how many for the first time' })
  newPeople!: number;
}

class RecapPlaceDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'praha-8' }) slug!: string;
  @ApiProperty({ example: 'Praha 8', description: 'Never an address' })
  name!: string;
  @ApiProperty() count!: number;
}

class RecapTipDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() startsAt!: Date;
  @ApiProperty({ type: RecapActivityDto }) activity!: RecapActivityDto;
  @ApiProperty() localityName!: string;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Whole km from my home locality; null without one',
  })
  distanceKm!: number | null;
}

class RecapMissedEventDto extends RecapTipDto implements RecapMissed {
  @ApiProperty({ description: 'How many people came' }) people!: number;
}

class RecapMissedDto {
  @ApiProperty() count!: number;
  @ApiProperty({ type: [RecapMissedEventDto], description: 'At most 3' })
  events!: RecapMissedEventDto[];
}

class RecapNextEventDto extends RecapTipDto implements RecapNext {
  @ApiProperty({ enum: ['open', 'approval'] })
  approvalMode!: 'open' | 'approval';
  @ApiProperty() missingToMin!: number;
  @ApiProperty({
    type: [PersonResponseDto],
    description: 'My friends who go („Petr jde“)',
  })
  friends!: PersonResponseDto[];
}

class RecapOrganizingDto implements RecapOrganizing {
  @ApiProperty() organized!: number;
  @ApiProperty({ description: 'Reached their minimum' }) held!: number;
  @ApiProperty({
    description:
      'Places taken at those, off the app too; whoever came twice counts twice',
  })
  people!: number;
  @ApiProperty({ description: 'Did not reach it' }) unfilled!: number;
  @ApiProperty({ description: 'Of the unfilled ones, the public ones' })
  toppable!: number;
}

/** GET /api/recaps/:period: only the signed-in user's own. */
export class RecapResponseDto implements Recap {
  @ApiProperty({ example: '2026-11' }) period!: string;
  @ApiProperty({ enum: ['month', 'year'] }) kind!: 'month' | 'year';
  @ApiProperty({ enum: RECAP_PERSONAS }) persona!: RecapPersona;
  @ApiProperty({
    description: 'Signed up in this period and has not been anywhere yet',
  })
  isNewcomer!: boolean;
  @ApiProperty({ type: RecapNumbersDto }) numbers!: RecapNumbersDto;
  @ApiProperty({
    type: [RecapActivityCountDto],
    description: 'At most 4, the most frequent first',
  })
  activities!: RecapActivityCountDto[];
  @ApiProperty({
    type: [RecapActivityDto],
    description: 'Tried for the first time („Poprvé“)',
  })
  firstTimes!: RecapActivityDto[];
  @ApiProperty({ type: RecapCrewDto }) crew!: RecapCrewDto;
  @ApiProperty({ type: RecapPlaceDto, nullable: true })
  topPlace!: RecapPlaceDto | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'One way as the crow flies from my home locality, all events together',
  })
  travelledKm!: number | null;
  @ApiProperty({
    type: RecapMissedDto,
    description: 'Public events I would like within 25 km that took place',
  })
  missed!: RecapMissedDto;
  @ApiProperty({ type: [RecapNextEventDto], description: 'At most 3' })
  next!: RecapNextEventDto[];
  @ApiProperty({
    type: RecapOrganizingDto,
    nullable: true,
    description: 'Null when I organized nothing',
  })
  organizing!: RecapOrganizingDto | null;
  @ApiProperty({
    type: RecapNumbersDto,
    nullable: true,
    description: 'The period before; null when the account was not there yet',
  })
  previous!: RecapNumbersDto | null;
  @ApiProperty({
    description: 'Whether the period before exists for me, on Free too',
  })
  hasPrevious!: boolean;
  @ApiProperty({
    type: [Number],
    nullable: true,
    example: [3, 10, 21],
    description: 'A month: the days I was somewhere, each once',
  })
  days!: number[] | null;
  @ApiProperty({
    type: [Number],
    nullable: true,
    description: 'A year: events of each month, January first',
  })
  byMonth!: number[] | null;
  @ApiProperty({ enum: ['free', 'plus'] }) plan!: 'free' | 'plus';
}
