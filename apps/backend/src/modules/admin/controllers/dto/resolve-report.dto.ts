import { MODERATION_REASON_MAX_LENGTH } from '@/modules/admin/domain/event-moderation';
import { REPORT_OUTCOMES, ReportOutcome } from '@/modules/report/domain/report';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/**
 * POST /admin/reports/:id/resolve (#596): what the superadmin did about it and why. `action_taken`
 * = the target was deactivated, blocked or deleted (status `resolved`); `dismissed` = nothing was
 * wrong with it (status `rejected`). The note is required, as the reason of a deactivation is.
 */
export class ResolveReportDto {
  @ApiProperty({
    enum: REPORT_OUTCOMES,
    description:
      'action_taken: the target was deactivated, blocked or deleted first; dismissed: nothing was wrong',
  })
  @IsIn(REPORT_OUTCOMES, {
    message: 'Vyber, jestli byl proveden zásah, nebo je nahlášení zamítnuté.',
  })
  outcome!: ReportOutcome;

  @ApiProperty({
    maxLength: MODERATION_REASON_MAX_LENGTH,
    example: 'Akce nabízí placené služby, deaktivovaná.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  // checked after the trim above: blanks are no reason
  @IsString({ message: 'Napiš, co jsi udělal(a) a proč.' })
  @IsNotEmpty({ message: 'Napiš, co jsi udělal(a) a proč.' })
  @MaxLength(MODERATION_REASON_MAX_LENGTH, {
    message: `Zpráva může mít nejvýš ${MODERATION_REASON_MAX_LENGTH} znaků.`,
  })
  note!: string;
}
