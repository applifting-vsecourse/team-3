import {
  REPORT_NOTE_MAX_LENGTH,
  REPORT_REASONS,
  REPORT_TARGET_TYPES,
  type ReportReason,
  type ReportTargetType,
} from '@/modules/report/domain/report';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

// trimmed; nothing left means no note
const trimToNull = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

/** POST /reports — „Nahlásit“ (#542, #67). */
export class CreateReportDto {
  @ApiProperty({ enum: REPORT_TARGET_TYPES, example: 'event' })
  @IsIn(REPORT_TARGET_TYPES, {
    message: 'Nahlásit jde akci, uživatele, skupinu nebo hodnocení.',
  })
  targetType!: ReportTargetType;

  @ApiProperty({ example: 'cmh1x2y3z0000abcd' })
  @IsString({ message: 'Chybí, co nahlašuješ.' })
  @IsNotEmpty({ message: 'Chybí, co nahlašuješ.' })
  targetId!: string;

  @ApiProperty({
    enum: REPORT_REASONS,
    description:
      'spam = Spam nebo podvod, inappropriate = Nevhodný obsah, dangerous = Nebezpečné chování, other = Něco jiného',
    example: 'spam',
  })
  @IsIn(REPORT_REASONS, { message: 'Vyber důvod nahlášení.' })
  reason!: ReportReason;

  @ApiProperty({
    required: false,
    nullable: true,
    type: String,
    maxLength: REPORT_NOTE_MAX_LENGTH,
    example: 'V popisu prodává permanentky do fitka.',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Poznámka musí být text.' })
  @MaxLength(REPORT_NOTE_MAX_LENGTH, {
    message: `Poznámka může mít nejvýš ${REPORT_NOTE_MAX_LENGTH} znaků.`,
  })
  note?: string | null;
}
