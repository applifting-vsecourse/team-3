import {
  REPORT_TARGET_TYPES,
  type ReportTargetType,
} from '@/modules/report/domain/report';
import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** A reported target (#71): an event, a user, a group or a rating, by its type and id. */
export class ReportTargetDto {
  @ApiProperty({ enum: REPORT_TARGET_TYPES, example: 'event' })
  @IsIn(REPORT_TARGET_TYPES)
  targetType!: ReportTargetType;

  @ApiProperty({ example: 'e3b0c442-98fc-1c14-9afb-f4c8996fb924' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  targetId!: string;
}
