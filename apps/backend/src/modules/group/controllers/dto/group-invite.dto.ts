import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength } from 'class-validator';

/** POST /groups/:id/invite-links: a one-time link to copy (#742). */
export class GroupInviteLinkDto {
  @ApiProperty({
    example: 'https://hobbyhub.cz/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa',
  })
  url!: string;

  @ApiProperty({ description: '7 days after it was created' })
  expiresAt!: string;
}

/** POST /groups/:id/email-invites */
export class SendGroupInviteEmailDto {
  @ApiProperty({ example: 'kamarad@example.cz', maxLength: 254 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(254)
  @IsEmail({}, { message: 'Tohle není platný e-mail.' })
  email!: string;
}

/** POST /groups/:id/email-invites: the invite went out (#742); the address is not kept. */
export class GroupEmailInviteDto {
  @ApiProperty({ description: '7 days after it was sent' })
  expiresAt!: string;
}

/** GET /group-invites/:code: where the invite leads. */
export class GroupInviteLookupResponseDto {
  @ApiProperty()
  groupId!: string;

  @ApiProperty()
  expiresAt!: string;
}

/** POST /group-invites/:code/accept */
export class AcceptGroupInviteResponseDto {
  @ApiProperty()
  groupId!: string;

  @ApiProperty({ enum: ['active'], description: 'Always a member at once' })
  status!: 'active';
}
