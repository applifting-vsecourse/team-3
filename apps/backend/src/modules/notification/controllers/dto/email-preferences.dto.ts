import type { EmailPreferences } from '@/modules/notification/domain/email-preferences';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, ValidateIf } from 'class-validator';

/** GET/PATCH /api/notifications/email-preferences (PO-13): true = the e-mails go. */
export class EmailPreferencesResponseDto implements EmailPreferences {
  @ApiProperty({ description: 'Připomínky akcí' })
  emailReminders!: boolean;
  @ApiProperty({ description: 'Změny a zrušení akcí, na které jdu' })
  emailEventUpdates!: boolean;
  @ApiProperty({ description: 'Žádosti a přátelé' })
  emailRequests!: boolean;
  @ApiProperty({ description: 'Zprávy organizátorů, oznámení a nové akce skupin' })
  emailMessages!: boolean;
  @ApiProperty({
    description:
      'Propagované akce v okolí (#104): nejvýš jeden e-mail za 7 dní',
  })
  emailRecommendations!: boolean;
}

/** Only the switches sent change. */
export class UpdateEmailPreferencesDto implements Partial<EmailPreferences> {
  @ApiPropertyOptional({ description: 'Připomínky akcí' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  emailReminders?: boolean;

  @ApiPropertyOptional({ description: 'Změny a zrušení akcí, na které jdu' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  emailEventUpdates?: boolean;

  @ApiPropertyOptional({ description: 'Žádosti a přátelé' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  emailRequests?: boolean;

  @ApiPropertyOptional({
    description: 'Zprávy organizátorů, oznámení a nové akce skupin',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  emailMessages?: boolean;

  @ApiPropertyOptional({
    description: 'Propagované akce v okolí (#104)',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  emailRecommendations?: boolean;
}
