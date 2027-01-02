import {
  PLACEMENT_KINDS,
  type PlacementKind,
} from '@/modules/premium/domain/placement';
import { ApiProperty } from '@nestjs/swagger';

class PlacementActivityDto {
  @ApiProperty() slug!: string;
}

class PlacementEventDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The organizer’s own image at GET /api/images/:key; null: the activity’s photo',
  })
  imageKey!: string | null;

  @ApiProperty({ type: PlacementActivityDto })
  activity!: PlacementActivityDto;
}

class PlacementDto {
  @ApiProperty() id!: string;

  @ApiProperty({
    enum: PLACEMENT_KINDS,
    description: 'topping: „Topováno“, promotion: „Promováno“',
  })
  kind!: PlacementKind;

  @ApiProperty({ type: PlacementEventDto })
  event!: PlacementEventDto;

  @ApiProperty() startsAt!: Date;

  @ApiProperty({
    description:
      'When it ends or ended; sooner than bought for once the event was cancelled or began',
  })
  endsAt!: Date;

  @ApiProperty() isRunning!: boolean;

  @ApiProperty({
    description:
      'The event was cancelled and the topping or promotion went back to the balance',
  })
  isRefunded!: boolean;

  @ApiProperty({
    description:
      'The event was cancelled and the promotion didn’t go back: people had been told of it',
  })
  isCutShort!: boolean;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'People approved from its start to its end, without the organizer; null once the event was handed over (its state is its organizer’s to see, pendingCount and missingToMin are 0 then)',
  })
  newPeople!: number | null;

  @ApiProperty({
    description: 'Requests waiting on an event still ahead; 0 otherwise',
  })
  pendingCount!: number;

  @ApiProperty({ description: 'People the event still needs to its minimum' })
  missingToMin!: number;

  @ApiProperty({
    description:
      'It is over, the event is ahead and short of people and nothing else runs on it: offer „Zviditelnit akci“',
  })
  canMakeVisible!: boolean;
}

/** GET /api/premium/me/placements */
export class PlacementsResponseDto {
  @ApiProperty({
    description:
      'Whether I organize any event: without one there is nothing to top or promote',
  })
  hasOwnEvent!: boolean;

  @ApiProperty({
    type: [PlacementDto],
    description: 'Those offering „Zviditelnit akci“ first, then the newest',
  })
  placements!: PlacementDto[];
}
