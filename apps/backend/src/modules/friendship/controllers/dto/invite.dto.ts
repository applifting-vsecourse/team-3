import { FRIENDSHIP_STATES } from '@/modules/friendship/controllers/dto/friendship.dto';
import type { FriendshipState } from '@/modules/friendship/domain/friendship';
import type {
  InviterView,
  MyInvite,
} from '@/modules/friendship/services/invite.service';
import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/** POST /api/invites/:code/accept: the onboarding's answer to „{jméno} tě sem zve“. */
export class AcceptInviteDto {
  @ApiProperty({
    description:
      'true = „Poslat žádost“: a friend request the inviter accepts or rejects (#554); false = „Teď ne“ (the inviter still hears the user joined)',
  })
  @IsBoolean()
  befriend!: boolean;
}

/** „Pozvi kamaráda“ on Můj profil. */
export class MyInviteResponseDto implements MyInvite {
  @ApiProperty({ example: 'q3Zr1hXkE0bLw9yT2vNcAa' }) code!: string;
  @ApiProperty({
    example: 'https://hobbyhub.cz/pozvanka/q3Zr1hXkE0bLw9yT2vNcAa',
    description: 'The link to share, on the configured frontend',
  })
  url!: string;
  @ApiProperty({ description: 'How many signed up through my link' })
  joinedCount!: number;
}

/**
 * Who invites: what their public profile shows anyway, and a number for the blurred „Kam jde“
 * (#554) — never an event.
 */
export class InviterResponseDto implements InviterView {
  @ApiProperty() id!: string;
  @ApiProperty({
    description: 'The nickname (#346): a visitor never gets the full name',
  })
  nickname!: string;
  @ApiProperty({
    type: [String],
    description: 'Up to 3 interests by name, for the sign-up banner',
  })
  interests!: string[];
  @ApiProperty({
    minimum: 0,
    maximum: 3,
    description:
      'How many upcoming public events the inviter goes to (organizes or has an approved place), at most 3 like a friend’s Kam jde. Only the number: the landing draws that many blurred placeholders, the events stay for friends.',
  })
  upcomingEventsCount!: number;
}

export class InviteStateResponseDto {
  @ApiProperty({
    enum: FRIENDSHIP_STATES,
    description:
      'How I stand to the inviter afterwards: outgoing = my request waits for them (#554); friends only when they had asked first',
  })
  state!: FriendshipState;
}
