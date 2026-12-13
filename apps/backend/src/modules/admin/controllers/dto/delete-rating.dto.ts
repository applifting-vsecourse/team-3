import { MODERATION_REASON_MAX_LENGTH } from '@/modules/admin/domain/event-moderation';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** POST /admin/ratings/:kind/:id/delete (#71): the reason is required and goes to the history. */
export class DeleteRatingDto {
  @ApiProperty({
    maxLength: MODERATION_REASON_MAX_LENGTH,
    example: 'Urážky místo hodnocení akce.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Napiš důvod smazání.' })
  @IsNotEmpty({ message: 'Napiš důvod smazání.' })
  @MaxLength(MODERATION_REASON_MAX_LENGTH, {
    message: `Důvod může mít nejvýš ${MODERATION_REASON_MAX_LENGTH} znaků.`,
  })
  reason!: string;
}
