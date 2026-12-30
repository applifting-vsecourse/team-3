import {
  PLACEMENT_KINDS,
  type PlacementKind,
} from '@/modules/premium/domain/placement';
import { ApiProperty } from '@nestjs/swagger';

class PlacementEventDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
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
}

/** GET /api/premium/me/placements */
export class PlacementsResponseDto {
  @ApiProperty({
    description:
      'Whether I organize any event: without one there is nothing to top or promote',
  })
  hasOwnEvent!: boolean;

  @ApiProperty({ type: [PlacementDto], description: 'The newest first' })
  placements!: PlacementDto[];
}
