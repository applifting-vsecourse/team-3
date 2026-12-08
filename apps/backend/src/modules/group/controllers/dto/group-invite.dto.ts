import {
  GROUP_INVITE_MAX_HOURS,
  GROUP_INVITE_MAX_USES,
  GROUP_INVITE_MIN_HOURS,
  GROUP_INVITE_MIN_USES,
} from '@/modules/group/domain/invite';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsInt, IsString, Max, MaxLength, Min } from 'class-validator';

class InviteLinkCreatorDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({
    description: 'The nickname, as any member sees an admin (#346)',
  })
  nickname!: string;
}

/** A shared link as the group's admins see it (#352). */
export class GroupInviteLinkDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'q3Zr1hXkE0bLw9yT2vNcAa' })
  code!: string;

  @ApiProperty({
    example: 'https://hobbyhub.cz/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa',
  })
  url!: string;

  @ApiProperty({
    description: 'As the admin chose: 1 hour to 14 days after it was created',
  })
  expiresAt!: string;

  @ApiProperty({
    description: 'How many people may join through it',
    example: 10,
  })
  maxUses!: number;

  @ApiProperty({ description: 'How many joined through it so far', example: 3 })
  useCount!: number;

  @ApiProperty({
    type: InviteLinkCreatorDto,
    nullable: true,
    description: 'Who created it; null when their account is gone',
  })
  createdBy!: InviteLinkCreatorDto | null;
}

/** GET /groups/:id/invite-links */
export class GroupInviteLinksResponseDto {
  @ApiProperty({
    type: [GroupInviteLinkDto],
    description: 'The links that still work, newest first',
  })
  links!: GroupInviteLinkDto[];
}

/** POST /groups/:id/invite-links: how long it is valid and how many may join through it. */
export class CreateGroupInviteLinkDto {
  @ApiProperty({
    minimum: GROUP_INVITE_MIN_HOURS,
    maximum: GROUP_INVITE_MAX_HOURS,
    example: 168,
    description: 'In hours: 1 hour to 14 days',
  })
  @IsInt({ message: 'Platnost zadej celým číslem.' })
  @Min(GROUP_INVITE_MIN_HOURS, { message: 'Odkaz musí platit aspoň hodinu.' })
  @Max(GROUP_INVITE_MAX_HOURS, { message: 'Odkaz může platit nejvýš 14 dní.' })
  validHours!: number;

  @ApiProperty({
    minimum: GROUP_INVITE_MIN_USES,
    maximum: GROUP_INVITE_MAX_USES,
    example: 10,
  })
  @IsInt({ message: 'Počet lidí zadej celým číslem.' })
  @Min(GROUP_INVITE_MIN_USES, {
    message: 'Přes odkaz se musí moct přidat aspoň 1 člověk.',
  })
  @Max(GROUP_INVITE_MAX_USES, {
    message: 'Přes odkaz se může přidat nejvýš 50 lidí.',
  })
  maxUses!: number;
}

/** POST /groups/:id/email-invites */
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

/** GET /groups/:id/email-invites */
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
