import type { InAppType } from '@/modules/notification/domain/in-app';
import type { TextPart } from '@/modules/notification/domain/sentence';
import type {
  Centre,
  CentreItem,
} from '@/modules/notification/services/notification-center.service';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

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
  'place_assigned',
  'event_repeated',
  'event_promoted',
];

class TextPartDto implements TextPart {
  @ApiProperty({ example: 'Jana Nováková' }) text!: string;
  @ApiProperty({ description: 'A name of a person, an event or a group' })
  isStrong!: boolean;
}

class NotificationPersonDto {
  @ApiProperty({
    example: 'Jana Nováková',
    description: 'As the sentence names them (#346)',
  })
  name!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Only when they show the photo to me (`canSee`), else the initials',
  })
  photoKey!: string | null;
}

class NotificationItemDto implements CentreItem {
  @ApiProperty({ description: 'Of the newest one in the row' }) id!: string;
  @ApiProperty({ enum: IN_APP_TYPES }) type!: InAppType;
  @ApiProperty({
    type: [TextPartDto],
    description:
      'The sentence in pieces: „Jana Nováková“ · „ se chce zúčastnit akce „“ · „Deskovky ve středu“ · „“.“. Several upozornění of one kind about one event or group from one day are one sentence: „Martin Dvořák a další 2 jdou na akci …“',
  })
  parts!: TextPart[];
  @ApiProperty({
    type: NotificationPersonDto,
    nullable: true,
    description: 'Whom it is about; null for what happened to a thing',
  })
  person!: NotificationPersonDto | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: '/akce/clx123#zadosti',
    description: 'Where a click leads in the frontend; null = nowhere',
  })
  path!: string | null;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({
    type: [String],
    description:
      'The unread in the row, for `POST /notifications/read`; empty = read',
  })
  unreadIds!: string[];
}

/** POST /api/notifications/read: a row, which may be several upozornění. */
export class MarkReadDto {
  @ApiProperty({ type: [String], description: '`unreadIds` of the row' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  ids!: string[];
}

/** GET /api/notifications: the centre (#86). */
export class NotificationListResponseDto implements Centre {
  @ApiProperty({
    type: [NotificationItemDto],
    description:
      'The newest 20 rows (or the 20 after `before`), without those in `waiting`',
  })
  items!: CentreItem[];
  @ApiProperty({ description: 'All unread, also beyond the listed' })
  unreadCount!: number;
  @ApiProperty({
    description: 'Older ones follow: ask again with `before` = the last id',
  })
  hasMore!: boolean;
  @ApiProperty({
    type: [NotificationItemDto],
    description:
      '„Čeká na tebe“ (#596): every one still waiting for me – a pending request to my event or group, for my friendship, a freed place I wait for – newest first, each on its own, also older than `items`; empty on a page of the history (`before`)',
  })
  waiting!: CentreItem[];
  @ApiProperty({ description: 'How many of `waiting` are unread: the bell' })
  waitingUnreadCount!: number;
}

/** GET /api/notifications?before=: the history, 20 rows at a time. */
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
