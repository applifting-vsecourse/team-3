import {
  GROUP_TYPES,
  GroupDetail,
  GroupSummary,
  GroupType,
  MyGroup,
} from '@/modules/group/domain/group';
import { PersonResponseDto } from '@/modules/person/controllers/dto/person.response.dto';
import { toPerson } from '@/modules/person/domain/person-name';
import { RatingSummaryDto } from '@/modules/rating/controllers/dto/received-ratings.dto';
import type { RatingSummary } from '@/modules/rating/domain/rating-summary';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class GroupCategoryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'hry' })
  slug!: string;

  @ApiProperty({ example: 'Hry' })
  name!: string;

  @ApiProperty({
    description: 'Icon name of the category (Figma: Activity tile)',
  })
  icon!: string;
}

class GroupActivityDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'deskove-hry' })
  slug!: string;

  @ApiProperty({ example: 'Deskové hry' })
  name!: string;

  @ApiProperty({ type: GroupCategoryDto })
  category!: GroupCategoryDto;
}

class GroupLocalityDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'praha-2' })
  slug!: string;

  @ApiProperty({ example: 'Praha 2' })
  name!: string;
}

class ViewerMembershipDto {
  @ApiProperty({ enum: ['admin', 'member'] })
  role!: 'admin' | 'member';

  @ApiProperty({ enum: ['pending', 'active', 'blocked'] })
  status!: 'pending' | 'active' | 'blocked';
}

/** An active admin (#346): the nickname, the full name only to the close. */
class GroupAdminDto extends PersonResponseDto {}

export class GroupResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Deskovky Vinohrady' })
  name!: string;

  @ApiProperty({ enum: GROUP_TYPES })
  type!: GroupType;

  @ApiProperty({ type: GroupActivityDto })
  activity!: GroupActivityDto;

  @ApiProperty({ type: GroupLocalityDto })
  locality!: GroupLocalityDto;

  @ApiProperty({
    example: 5,
    description: 'Approved members incl. admins; pending requests not counted',
  })
  memberCount!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    format: 'uuid',
    description:
      "The admins' own photo (#77), at GET /api/images/{imageKey}; null = show the activity's photo",
  })
  imageKey!: string | null;

  @ApiProperty({
    type: ViewerMembershipDto,
    nullable: true,
    description:
      "The signed-in viewer's own membership (QA-05: a card says „Jsi členem“, „Spravuješ“, „Čeká na schválení“); null for a visitor or a non-member",
  })
  viewerMembership!: ViewerMembershipDto | null;

  @ApiProperty({
    description:
      '„Nabíráme nové členy“ is off (#606): not in the list, nobody new joins or asks',
  })
  recruitingPaused!: boolean;

  static fromDomain(group: GroupSummary): GroupResponseDto {
    return {
      id: group.id,
      name: group.name,
      type: group.type,
      activity: group.activity,
      locality: group.locality,
      memberCount: group.memberCount,
      imageKey: group.imageKey,
      viewerMembership: group.viewerMembership ?? null,
      recruitingPaused: group.recruitingPaused,
    };
  }
}

export class GroupDetailResponseDto extends GroupResponseDto {
  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ enum: ['active', 'inactive', 'hidden'] })
  status!: 'active' | 'inactive' | 'hidden';

  @ApiProperty({ type: [GroupAdminDto] })
  admins!: GroupAdminDto[];

  @ApiProperty({
    type: RatingSummaryDto,
    description:
      'How participants rated the group as an organizer (#98): the average of all its events, members-only ones too, the same for every viewer; without deleted ratings and events a superadmin hid or deleted',
  })
  rating!: RatingSummaryDto;

  @ApiPropertyOptional({
    description:
      'When it was last saved; the edit form sends it back (QA-A434)',
  })
  updatedAt?: Date;

  /**
   * Inherited from the card, it would answer a group page without its admins: the page goes
   * through `fromDetail`, which names them for the viewer (#346).
   */
  static override fromDomain(): never {
    throw new Error(
      'A group page goes through GroupDetailResponseDto.fromDetail',
    );
  }

  /** `close`: whose full name the viewer sees among the admins (#346). */
  static fromDetail(
    group: GroupDetail,
    close: ReadonlySet<string>,
    rating: RatingSummary,
  ): GroupDetailResponseDto {
    return {
      ...GroupResponseDto.fromDomain(group),
      description: group.description,
      status: group.status,
      // only who they are and where their profile is, whatever the domain carries
      admins: group.admins.map((admin) => toPerson(admin, close)),
      rating: { average: rating.average, count: rating.count },
      updatedAt: group.updatedAt,
    };
  }
}

class MyMembershipDto {
  @ApiProperty({ enum: ['admin', 'member'] })
  role!: 'admin' | 'member';

  @ApiProperty({
    enum: ['active', 'pending'],
    description: 'pending: my request waits for an admin',
  })
  status!: 'active' | 'pending';
}

/** GET /me/groups (B-056) */
export class MyGroupResponseDto extends GroupResponseDto {
  @ApiProperty({ type: MyMembershipDto })
  membership!: MyMembershipDto;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 1,
    description:
      'Requests waiting for the admins; only in a group I run as an active admin, null otherwise',
  })
  pendingRequests!: number | null;

  static fromDomain(group: MyGroup): MyGroupResponseDto {
    return {
      ...GroupResponseDto.fromDomain(group),
      membership: group.membership,
      pendingRequests: group.pendingRequests,
    };
  }
}
