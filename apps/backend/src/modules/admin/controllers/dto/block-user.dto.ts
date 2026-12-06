import { MODERATION_REASON_MAX_LENGTH } from '@/modules/admin/domain/event-moderation';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ReportTargetDto } from './report-target.dto';

/**
 * POST /admin/users/:id/block (PO 26. 11.): the reason is required and goes to the history;
 * `report` names the target whose reports the block answers too (#71).
 */
export class BlockUserDto {
  @ApiProperty({
    maxLength: MODERATION_REASON_MAX_LENGTH,
    example: 'Opakovaně posílá spam do zpráv skupiny.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Napiš důvod zablokování.' })
  @IsNotEmpty({ message: 'Napiš důvod zablokování.' })
  @MaxLength(MODERATION_REASON_MAX_LENGTH, {
    message: `Důvod může mít nejvýš ${MODERATION_REASON_MAX_LENGTH} znaků.`,
  })
  reason!: string;

  /**
   * The reported event, group or rating the block comes from (#71, „Zablokovat organizátora“ in
   * the queue): its open reports are resolved with the profile's.
   */
  @ApiPropertyOptional({ type: ReportTargetDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ReportTargetDto)
  report?: ReportTargetDto;
}
