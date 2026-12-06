import {
  EVENT_FILTERS,
  GROUP_FILTERS,
  USER_FILTERS,
  type EventFilter,
  type GroupFilter,
  type UserFilter,
} from '@/modules/admin/domain/directory';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** The search and the page every list of „Akce a lidé“ (#353) takes. */
class DirectoryQueryDto {
  @ApiPropertyOptional({ maxLength: 100, example: 'volejbal' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page: number = 1;
}

export class AdminEventsQueryDto extends DirectoryQueryDto {
  @ApiPropertyOptional({
    enum: EVENT_FILTERS,
    default: 'all',
    description: 'reported = with an open report',
  })
  @IsOptional()
  @IsIn(EVENT_FILTERS)
  filter: EventFilter = 'all';

  @ApiPropertyOptional({
    description:
      'Only events in this locality (GET /localities): a city includes all its districts, a district only itself',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  localityId?: string;
}

export class AdminUsersQueryDto extends DirectoryQueryDto {
  @ApiPropertyOptional({
    enum: USER_FILTERS,
    default: 'all',
    description:
      'reported = an open report on the user or on what they run; new = signed up in the last 7 days',
  })
  @IsOptional()
  @IsIn(USER_FILTERS)
  filter: UserFilter = 'all';
}

export class AdminGroupsQueryDto extends DirectoryQueryDto {
  @ApiPropertyOptional({ enum: GROUP_FILTERS, default: 'all' })
  @IsOptional()
  @IsIn(GROUP_FILTERS)
  filter: GroupFilter = 'all';
}
