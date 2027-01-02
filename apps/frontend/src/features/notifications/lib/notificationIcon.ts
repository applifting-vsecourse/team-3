import {
  Ban,
  Bell,
  CalendarDays,
  Check,
  Clock,
  DoorOpen,
  EyeOff,
  Hourglass,
  KeyRound,
  MessageSquareText,
  Star,
  TrendingUp,
  UserMinus,
  X,
  type LucideIcon,
} from "lucide-react"

/** `isEnd`: what it is about is over, so the icon is red like the actions that end things. */
type NotificationIcon = { icon: LucideIcon; isEnd?: boolean }

/**
 * What happened, for the rows without a person: the kinds about one („Jana jde na akci …“) have
 * their picture instead. The type is a string from the API, so a newer kind than this list, or a
 * person who is gone, gets the bell.
 */
const ICONS: Partial<Record<string, NotificationIcon>> = {
  request_approved: { icon: Check },
  request_rejected: { icon: X },
  request_expired: { icon: Hourglass },
  participant_removed: { icon: UserMinus },
  event_changed: { icon: Clock },
  event_cancelled: { icon: Ban, isEnd: true },
  event_hidden: { icon: EyeOff, isEnd: true },
  event_hidden_organizer: { icon: EyeOff, isEnd: true },
  event_message: { icon: MessageSquareText },
  event_rated: { icon: Star },
  event_promoted: { icon: TrendingUp },
  participant_rated: { icon: Star },
  participant_reminder: { icon: CalendarDays },
  organizer_reminder: { icon: CalendarDays },
  place_freed: { icon: DoorOpen },
  place_assigned: { icon: Check },
  group_announcement: { icon: MessageSquareText },
  group_request_approved: { icon: Check },
  group_request_rejected: { icon: X },
  // the key is a group's administration, the crown is HobbyHub Plus
  group_admin_granted: { icon: KeyRound },
  group_deactivated: { icon: Ban, isEnd: true },
  group_member_removed: { icon: UserMinus },
  group_member_blocked: { icon: UserMinus },
}

export const notificationIcon = (type: string): NotificationIcon => ICONS[type] ?? { icon: Bell }
