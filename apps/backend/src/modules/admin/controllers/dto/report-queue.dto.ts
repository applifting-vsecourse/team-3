import { MODERATION_REASON_MAX_LENGTH } from '@/modules/admin/domain/event-moderation';
import {
  QUEUE_SORTS,
  QUEUE_STATUSES,
  QUEUE_TYPES,
  type QueueSort,
  type QueueStatus,
  type QueueType,
} from '@/modules/admin/domain/report-queue';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ReportTargetDto } from './report-target.dto';

/** GET /admin/reports (#71): the chips, the order and the page. */
export class ReportQueueQueryDto {
  @ApiPropertyOptional({ enum: QUEUE_STATUSES, default: 'open' })
  @IsOptional()
  @IsIn(QUEUE_STATUSES)
  status: QueueStatus = 'open';

  @ApiPropertyOptional({
    enum: QUEUE_TYPES,
    default: 'all',
    description: 'rating = both a participant’s and an organizer’s rating',
  })
  @IsOptional()
  @IsIn(QUEUE_TYPES)
  type: QueueType = 'all';

  @ApiPropertyOptional({
    enum: QUEUE_SORTS,
    default: 'oldest',
    description:
      'oldest = the longest waiting first, newest = the latest report first, most = the most reports first',
  })
  @IsOptional()
  @IsIn(QUEUE_SORTS)
  sort: QueueSort = 'oldest';

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page: number = 1;
}

/**
 * POST /admin/reports/dismiss (#71): „Zamítnout nahlášení“ of one target or of the selected, with
 * why when the superadmin writes it (#596, review #698; optional, as in Figma S-01zd): the reports
 * keep it (`resolutionNote`). Blank is no reason: it is stored as none.
 */
export class DismissReportsDto {
  @ApiProperty({ type: [ReportTargetDto], minItems: 1, maxItems: 100 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReportTargetDto)
  targets!: ReportTargetDto[];

  @ApiPropertyOptional({
    maxLength: MODERATION_REASON_MAX_LENGTH,
    example: 'Bez konkrétního porušení pravidel.',
  })
  // trimmed; blank is no reason, so it becomes none
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString({ message: 'Důvod musí být text.' })
  @MaxLength(MODERATION_REASON_MAX_LENGTH, {
    message: `Důvod může mít nejvýš ${MODERATION_REASON_MAX_LENGTH} znaků.`,
  })
  note?: string;
}
