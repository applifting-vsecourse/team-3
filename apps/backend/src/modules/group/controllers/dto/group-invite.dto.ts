import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength } from 'class-validator';

/** GET/POST /groups/:id/invite (#352): the group's invite link for its admins. */
export class GroupInviteResponseDto {
  @ApiProperty({ example: 'q3Zr1hXkE0bLw9yT2vNcAa' })
  code!: string;

  @ApiProperty({
    example: 'https://hobbyhub.cz/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa',
  })
  url!: string;

  @ApiProperty({ description: '14 days after the link was created' })
  expiresAt!: string;

  @ApiProperty({ description: 'The link no longer works; create a new one' })
  isExpired!: boolean;
}

/** GET /groups/:id/invite: null when the group has no link (never created, or revoked). */
export class GroupInviteStateResponseDto {
  @ApiProperty({ type: GroupInviteResponseDto, nullable: true })
  invite!: GroupInviteResponseDto | null;
}

/** POST /groups/:id/invite/email */
export class SendGroupInviteEmailDto {
  @ApiProperty({ example: 'kamarad@example.cz', maxLength: 254 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(254)
  @IsEmail({}, { message: 'Zadej platný e-mail.' })
  email!: string;
}

/** GET /group-invites/:code: where the link leads. */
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
