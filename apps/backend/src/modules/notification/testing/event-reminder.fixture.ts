import {
  ReminderEvent,
  ReminderRecipient,
} from '@/modules/notification/domain/event-reminder';

export const reminderUser = (id: string): ReminderRecipient => ({
  id,
  email: `${id}@example.test`,
  emailVerified: true,
  blockedAt: null,
  deletedAt: null,
});

/** Saturday 28. 11. 2026, 18:00 Prague; one approved of the minimum of 4. */
/** A place got well before the reminder (a week before the start). */
export const reminderParticipation = (
  user: ReminderRecipient,
): ReminderEvent['participations'][number] => ({
  approvedAt: new Date('2026-11-21T17:00:00Z'),
  createdAt: new Date('2026-11-21T17:00:00Z'),
  user,
});

export const reminderEvent = (): ReminderEvent => ({
  id: 'event-1',
  title: 'Večer u deskovek',
  startsAt: new Date('2026-11-28T17:00:00Z'),
  endsAt: new Date('2026-11-28T20:00:00Z'),
  address: 'Herna Karlín, Praha',
  status: 'published',
  visibility: 'public',
  promotedUntil: null,
  promotions: [],
  minParticipants: 4,
  offAppCount: 0,
  maxParticipants: 8,
  organizerUserId: 'organizer',
  organizer: reminderUser('organizer'),
  pendingRequests: 0,
  participations: [
    reminderParticipation(reminderUser('alice')),
    reminderParticipation(reminderUser('bob')),
  ],
});
