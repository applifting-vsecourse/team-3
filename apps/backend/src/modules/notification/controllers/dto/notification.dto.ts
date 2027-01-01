import type { InAppType } from '@/modules/notification/domain/in-app';
import type {
  Centre,
  CentreItem,
  WaitingItem,
} from '@/modules/notification/services/notification-center.service';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export const IN_APP_TYPES: InAppType[] = [
  'request_received',
  'participant_joined',
  'participant_left',
  'participant_removed',
  'request_approved',
  'request_rejected',
  'request_expired',
  'event_changed',
  'event_cancelled',
  'event_hidden',
  'event_hidden_organizer',
  'event_message',
  'group_announcement',
  'group_join_request',
  'group_request_approved',
  'group_request_rejected',
  'group_admin_granted',
  'group_deactivated',
  'group_member_removed',
  'group_member_blocked',
  'group_invite_joined',
  'friend_request',
  'friend_accepted',
  'event_rated',
  'participant_rated',
  'friend_invite_joined',
  'participant_reminder',
  'organizer_reminder',
  'friend_invite_joined_request',
  'place_freed',
  'event_repeated',
  'month_recap',
];

class NotificationItemDto implements CentreItem {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: IN_APP_TYPES }) type!: InAppType;
  @ApiProperty({
    example: 'Jana Nováková se chce zúčastnit akce „Deskovky ve středu“.',
  })
  text!: string;
  @ApiProperty({
    example: '/akce/clx123#zadosti',
    description: 'Where a click leads in the frontend',
  })
  path!: string;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'null = unread',
  })
  readAt!: Date | null;
}

class WaitingPersonDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'Jana N.' }) nickname!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description:
      '#346: only when close to me — who asks to my event or group is; who asks for friendship is not yet',
  })
  fullName!: string | null;
}

class WaitingDecisionDto {
  @ApiProperty({ enum: ['event', 'group', 'friend'] })
  kind!: 'event' | 'group' | 'friend';
  @ApiProperty({
    description: 'The event or the group; for a friendship who asked',
  })
  targetId!: string;
  @ApiProperty({ type: WaitingPersonDto, description: 'Who asked' })
  person!: WaitingPersonDto;
  @ApiProperty({
    description:
      'A group that does not recruit now (#606): a rejected applicant may ask again only later; false for the rest',
  })
  recruitingPaused!: boolean;
}

class WaitingItemDto extends NotificationItemDto implements WaitingItem {
  @ApiProperty({
    type: WaitingDecisionDto,
    nullable: true,
    description:
      "What the row's buttons decide (Schválit/Zamítnout, Přijmout/Zamítnout); null on a freed place, which is only a link",
  })
  decision!: WaitingItem['decision'];
}

/** GET /api/notifications: the centre (#86). */
export class NotificationListResponseDto implements Centre {
  @ApiProperty({
    type: [NotificationItemDto],
    description: 'The newest 50 (or the 50 before `before`), newest first',
  })
  items!: CentreItem[];
  @ApiProperty({ description: 'All unread, also beyond the 50 listed' })
  unreadCount!: number;
  @ApiProperty({
    description: 'Older ones follow: ask again with `before` = the last id',
  })
  hasMore!: boolean;
  @ApiProperty({
    type: [WaitingItemDto],
    description:
      '„Čeká na tebe“ (#596): every one still waiting for me – a pending request to my event or group, for my friendship, a freed place I wait for – newest first, also older than `items`; empty on a page of the history (`before`)',
  })
  waiting!: WaitingItem[];
  @ApiProperty({ description: 'How many of `waiting` are unread: the bell' })
  waitingUnreadCount!: number;
}

/** GET /api/notifications?before=: the history, 50 at a time. */
export class ListNotificationsQueryDto {
  @ApiPropertyOptional({
    description: 'The id of the last one shown: the page after it',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  before?: string;
}

/** GET /api/notifications/unread-count: the bell's numbers (#596). */
export class UnreadCountResponseDto {
  @ApiProperty({
    description:
      'The bell’s number: unread upozornění that still wait for me (see `waiting`)',
  })
  count!: number;
  @ApiProperty({
    description: 'All unread, for „Označit vše jako přečtené“',
  })
  unread!: number;
}

/** POST /api/notifications/read-all. */
export class MarkAllReadResponseDto {
  @ApiProperty({ description: 'How many were unread' })
  marked!: number;
}
