import {
  EMAIL_GROUPS,
  type EmailGroup,
} from '@/modules/notification/domain/email-preferences';
import { ApiProperty } from '@nestjs/swagger';

/** /api/email-unsubscribe/:token (QA-A059): which switch the link is for, and where it stands. */
export class EmailUnsubscribeResponseDto {
  @ApiProperty({
    enum: EMAIL_GROUPS,
    description: 'Přepínač z nastavení e-mailů (PO-13), kterého se odkaz týká',
  })
  group!: EmailGroup;

  @ApiProperty({ description: 'true = tyhle e-maily chodí' })
  isSubscribed!: boolean;
}
