import { MODERATION_REASON_MAX_LENGTH } from '@/modules/admin/domain/event-moderation';
import {
  BLOCK_REASON_KINDS,
  UPCOMING_CHOICES,
  type BlockReasonKind,
  type UpcomingChoice,
} from '@/modules/admin/domain/user-moderation';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/**
 * POST /admin/users/:id/block (PO 26. 11., #71, Figma S-02b): the reason's kind and its text
 * are required and go to the history and to the blocked user's e-mail; what becomes of their
 * upcoming events.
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

  @ApiProperty({ enum: BLOCK_REASON_KINDS, example: 'spam' })
  @IsIn(BLOCK_REASON_KINDS, { message: 'Vyber důvod zablokování.' })
  reasonKind!: BlockReasonKind;

  @ApiProperty({
    enum: UPCOMING_CHOICES,
    description:
      'cancel: the upcoming events are cancelled and the people signed up e-mailed, unblocking does not bring them back; deactivate: hidden without an e-mail, unblocking publishes them again',
  })
  @IsIn(UPCOMING_CHOICES, {
    message: 'Vyber, co bude s nadcházejícími akcemi.',
  })
  upcoming!: UpcomingChoice;
}
