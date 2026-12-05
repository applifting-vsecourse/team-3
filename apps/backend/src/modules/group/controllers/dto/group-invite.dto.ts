import {
  GROUP_INVITE_DEFAULT_MAX_USES,
  GROUP_INVITE_DEFAULT_VALID_DAYS,
  GROUP_INVITE_MAX_USES_OPTIONS,
  GROUP_INVITE_VALID_DAYS_OPTIONS,
  type GroupInviteMaxUses,
  type GroupInviteValidDays,
} from '@/modules/group/domain/invite';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/** GET/POST /groups/:id/invite (#352): the group's shared link for its admins. */
export class GroupInviteResponseDto {
  @ApiProperty({ example: 'q3Zr1hXkE0bLw9yT2vNcAa' })
  code!: string;

  @ApiProperty({
    example: 'https://hobbyhub.cz/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa',
  })
  url!: string;

  @ApiProperty({
    description: 'As the admin chose: 1, 7 or 14 days after it was created',
  })
  expiresAt!: string;

  @ApiProperty({ description: 'The link no longer works; create a new one' })
  isExpired!: boolean;

  @ApiProperty({
    description: 'How many people may join through it',
    example: 10,
  })
  maxUses!: number;

  @ApiProperty({ description: 'How many joined through it so far', example: 3 })
  useCount!: number;

  @ApiProperty({
    description: 'Nobody more may join through it; create a new one',
  })
  isUsedUp!: boolean;
}

/** GET /groups/:id/invite: null when the group has no link (never created, or revoked). */
export class GroupInviteStateResponseDto {
  @ApiProperty({ type: GroupInviteResponseDto, nullable: true })
  invite!: GroupInviteResponseDto | null;
}

/** POST /groups/:id/invite: how long it is valid and how many may join through it. */
export class CreateGroupInviteDto {
  @ApiPropertyOptional({
    enum: GROUP_INVITE_VALID_DAYS_OPTIONS,
    default: GROUP_INVITE_DEFAULT_VALID_DAYS,
  })
  @IsOptional()
  @IsIn(GROUP_INVITE_VALID_DAYS_OPTIONS)
  validDays?: GroupInviteValidDays;

  @ApiPropertyOptional({
    enum: GROUP_INVITE_MAX_USES_OPTIONS,
    default: GROUP_INVITE_DEFAULT_MAX_USES,
  })
  @IsOptional()
  @IsIn(GROUP_INVITE_MAX_USES_OPTIONS)
  maxUses?: GroupInviteMaxUses;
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

/** A personal invite that still waits (#352). */
export class GroupEmailInviteDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'kamarad@example.cz' })
  email!: string;

  @ApiProperty({ description: '14 days after it was sent' })
  expiresAt!: string;
}

/** GET /groups/:id/invite/emails */
export class GroupEmailInvitesResponseDto {
  @ApiProperty({ type: [GroupEmailInviteDto], description: 'Newest first' })
  invites!: GroupEmailInviteDto[];
}

/** GET /group-invites/:code: where the invite leads. */
export class GroupInviteLookupResponseDto {
  @ApiProperty()
  groupId!: string;

  @ApiProperty()
  expiresAt!: string;

  @ApiProperty({
    enum: ['link', 'email'],
    description:
      'email: personal, only for an account on the address it was sent to',
  })
  kind!: 'link' | 'email';
}

/** POST /group-invites/:code/accept */
export class AcceptGroupInviteResponseDto {
  @ApiProperty()
  groupId!: string;

  @ApiProperty({ enum: ['active'], description: 'Always a member at once' })
  status!: 'active';
}
