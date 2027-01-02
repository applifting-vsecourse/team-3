import {
  GroupMemberEntry,
  GroupMembers,
} from '@/modules/group/domain/membership';
import { personName } from '@/modules/person/domain/person-name';
import { ApiProperty } from '@nestjs/swagger';

class GroupMemberEntryDto {
  @ApiProperty({
    description:
      "The member's or applicant's user id, for the public profile `GET /api/users/:userId` (#289)",
  })
  userId!: string;

  @ApiProperty({ description: 'What everyone sees (#346)', example: 'Kuba' })
  nickname!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'First name and surname (#346): an admin sees them of every member and applicant; of a blocked user (#63) only when close to them otherwise',
    example: 'Jakub Král',
  })
  fullName!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The profile photo at GET /api/images/{photoKey}; null when there is none or they do not show it to the viewer (photoVisibility)',
  })
  photoKey!: string | null;

  @ApiProperty({ enum: ['admin', 'member'] })
  role!: 'admin' | 'member';

  @ApiProperty({
    type: String,
    format: 'date-time',
    description:
      'When they asked (a request), joined (a member) or were blocked (#63)',
  })
  since!: Date;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      "The applicant's message to the admins (#175); always null for a member",
    example: 'Ahoj, v Pardubicích jsem hrál krajskou ligu.',
  })
  message!: string | null;

  @ApiProperty({
    enum: ['link', 'email'],
    nullable: true,
    description:
      '#352: an active member who came through the shared link or a personal e-mail invite; null otherwise',
  })
  joinedVia!: 'link' | 'email' | null;

  static fromDomain(
    {
      userId,
      name,
      nickname,
      role,
      since,
      message,
      joinedVia,
    }: GroupMemberEntry,
    close: ReadonlySet<string>,
    photos: ReadonlyMap<string, string>,
  ): GroupMemberEntryDto {
    return {
      userId,
      ...personName({ id: userId, name, nickname }, close),
      photoKey: photos.get(userId) ?? null,
      role,
      since,
      message,
      joinedVia,
    };
  }
}

/** GET /groups/:id/members — the group's management (Figma D-07). */
export class GroupMembersResponseDto {
  @ApiProperty({
    type: [GroupMemberEntryDto],
    description: 'Pending requests, oldest first',
  })
  requests!: GroupMemberEntryDto[];

  @ApiProperty({
    type: [GroupMemberEntryDto],
    description: 'Active members, admins first',
  })
  members!: GroupMemberEntryDto[];

  @ApiProperty({
    type: [GroupMemberEntryDto],
    description: 'Blocked users (#63), the newest block first',
  })
  blocked!: GroupMemberEntryDto[];

  /** `close`: whose full name the viewer sees (#346); `photos`: whose photo, by their id. */
  static fromDomain(
    members: GroupMembers,
    close: ReadonlySet<string>,
    photos: ReadonlyMap<string, string>,
  ): GroupMembersResponseDto {
    const toDto = (entry: GroupMemberEntry): GroupMemberEntryDto =>
      GroupMemberEntryDto.fromDomain(entry, close, photos);
    return {
      requests: members.requests.map(toDto),
      members: members.members.map(toDto),
      blocked: members.blocked.map(toDto),
    };
  }
}

/** POST /groups/:id/join */
export class JoinGroupResponseDto {
  @ApiProperty({
    enum: ['active', 'pending'],
    description:
      'active: a member at once (public); pending: a request (closed)',
  })
  status!: 'active' | 'pending' | 'blocked';
}
