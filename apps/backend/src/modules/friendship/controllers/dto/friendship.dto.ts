import type {
  FriendLists,
  FriendPerson,
  FriendRequest,
} from '@/modules/friendship/domain/friend-list';
import type { FriendshipState } from '@/modules/friendship/domain/friendship';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export const FRIENDSHIP_STATES: FriendshipState[] = [
  'none',
  'outgoing',
  'incoming',
  'friends',
  'self',
];

/** PATCH /api/friends/:userId: the only change the addressee makes is rejecting. */
export class UpdateFriendshipDto {
  @ApiProperty({
    enum: ['rejected'],
    description:
      'Quietly reject the request waiting for me; the other still sees it as sent',
  })
  @IsIn(['rejected'])
  status!: 'rejected';
}

/**
 * POST /api/friends/:userId?intent=accept: „Přijmout“ only accepts the request waiting for me;
 * when it is gone meanwhile, 409 NO_REQUEST instead of a new request of mine (QA-A109).
 */
export class RequestFriendshipQueryDto {
  @ApiPropertyOptional({
    enum: ['accept'],
    description:
      'accept: only accept the waiting request, never send one; without it „Přidat do přátel“',
  })
  @IsOptional()
  @IsIn(['accept'])
  intent?: 'accept';
}

/**
 * DELETE /api/friends/:userId?intent=cancel|unfriend: what the button meant (QA-A108). „Zrušit
 * žádost“ on a request accepted meanwhile is 409 ALREADY_FRIENDS, it doesn't end the friendship.
 */
export class RemoveFriendshipQueryDto {
  @ApiPropertyOptional({
    enum: ['cancel', 'unfriend'],
    description:
      'cancel: only my waiting request; unfriend: only an accepted friendship; without it either',
  })
  @IsOptional()
  @IsIn(['cancel', 'unfriend'])
  intent?: 'cancel' | 'unfriend';
}

/** How I stand to the other person after the action, for their profile's button. */
export class FriendshipStateResponseDto {
  @ApiProperty({
    enum: FRIENDSHIP_STATES,
    description:
      'friends; outgoing = my request waits (also after a silent rejection); incoming = theirs waits for me; none; self',
  })
  state!: FriendshipState;
}

class FriendInterestDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

class FriendPersonDto implements FriendPerson {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'What everyone sees (#346)' }) nickname!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      "A friend's first name and surname (#346); a request's only when the person is close to me otherwise",
  })
  fullName!: string | null;
  @ApiProperty({ type: [FriendInterestDto] })
  interests!: FriendPerson['interests'];
}

class FriendRequestDto implements FriendRequest {
  @ApiProperty({ type: FriendPersonDto }) person!: FriendPerson;
  @ApiProperty() requestedAt!: Date;
}

/** „Lidé, které znám“ (Figma B-05f, B-09): all of them at once, no paging (#307). */
export class FriendListsResponseDto implements FriendLists {
  @ApiProperty({
    type: [FriendPersonDto],
    description: 'Friends by nickname (Czech order)',
  })
  friends!: FriendPerson[];
  @ApiProperty({
    type: [FriendRequestDto],
    description: 'Requests waiting for me, the newest first',
  })
  incoming!: FriendRequest[];
  @ApiProperty({
    type: [FriendRequestDto],
    description:
      'My requests, the newest first; a quietly rejected one looks the same',
  })
  outgoing!: FriendRequest[];
}
