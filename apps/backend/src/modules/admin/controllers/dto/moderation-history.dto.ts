import {
  HISTORY_FILTERS,
  HISTORY_PERIODS,
  type HistoryFilter,
  type HistoryPeriod,
} from '@/modules/admin/domain/moderation-history';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** GET /admin/actions/export (#71): the history's chips, period and search. */
export class HistoryExportQueryDto {
  @ApiPropertyOptional({
    enum: HISTORY_FILTERS,
    default: 'all',
    description:
      'event, group, user, rating = what it was about (rating = both kinds); dismissed = dismissals; reverted = reverted interventions',
  })
  @IsOptional()
  @IsIn(HISTORY_FILTERS)
  filter: HistoryFilter = 'all';

  @ApiPropertyOptional({ enum: HISTORY_PERIODS, default: 'all' })
  @IsOptional()
  @IsIn(HISTORY_PERIODS)
  period: HistoryPeriod = 'all';

  @ApiPropertyOptional({
    maxLength: 100,
    description: 'In the reason, the admin’s name and the target’s name',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  q: string = '';
}

/** GET /admin/actions (#71): the same, 20 a page. */
export class HistoryQueryDto extends HistoryExportQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page: number = 1;
}
