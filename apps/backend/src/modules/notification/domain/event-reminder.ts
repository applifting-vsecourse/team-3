import { pragueDayOf } from '@/modules/event/domain/prague-day';
import { emailAllowed, EmailPreferences } from './email-preferences';
import { formatRange, formatWhen } from './format-when';
import { InAppMessage } from './in-app';
import { ComposedMessage } from './messages';

/**
 * Scheduled e-mails before an event (#405, B-043): the participants'
 * reminder a day before, and the organizer's overview 48 and 24 hours before
 * while the event is short of its minimum. Pure: the repository supplies the
 * event, the service decides nothing on its own.
 */

export type ReminderRecipient = {
  id: string;
  email: string;
  emailVerified: boolean;
  blockedAt: Date | null;
  deletedAt: Date | null;
} & Partial<EmailPreferences>;

export type ReminderEvent = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  address: string;
  status: 'published' | 'cancelled' | 'hidden' | 'deleted';
  minParticipants: number;
  organizerUserId: string;
  organizer: ReminderRecipient;
  /**
   * Approved participations only; they are also the occupancy (B-020).
   * `approvedAt` (else `createdAt`) is when the place was got.
   */
  participations: {
    approvedAt: Date | null;
    createdAt: Date;
    user: ReminderRecipient;
  }[];
};

/**
 * `participant` is the e-mail, `participant-in-app` the upozornění in the
 * centre (PO-13): two rows in the send log, so neither is ever repeated by a
 * retry of the other.
 */
export type ReminderKind =
  'participant' | 'participant-in-app' | 'organizer-48h' | 'organizer-24h';

export type EventReminder = {
  kind: ReminderKind;
  userId: string;
  email: string;
};

const HOUR = 3600_000;

/**
 * How long a reminder stays due after its moment: the scheduler runs every
 * 15 minutes, so 4 hours cover retries (3 attempts) and a few hours of
 * outage, yet a reminder never arrives much later than promised.
 */
export const REMINDER_GRACE_HOURS = 4;

/** Hours before the start when each e-mail becomes due. */
const DUE_HOURS = { 'organizer-48h': 48, 'organizer-24h': 24 } as const;
export const PARTICIPANT_REMINDER_HOURS = 24;

/** Whether `now` falls in [startsAt − hours, startsAt − hours + grace). */
export const isDue = (startsAt: Date, hours: number, now: Date): boolean => {
  const due = startsAt.getTime() - hours * HOUR;
  return (
    now.getTime() >= due && now.getTime() < due + REMINDER_GRACE_HOURS * HOUR
  );
};

/** The organizer overview due now, if any (the two windows never overlap). */
export const organizerOverviewDue = (
  startsAt: Date,
  now: Date,
): 'organizer-48h' | 'organizer-24h' | null =>
  isDue(startsAt, DUE_HOURS['organizer-48h'], now)
    ? 'organizer-48h'
    : isDue(startsAt, DUE_HOURS['organizer-24h'], now)
      ? 'organizer-24h'
      : null;

const active = (user: ReminderRecipient): boolean =>
  user.blockedAt === null && user.deletedAt === null;

/**
 * Nobody blocked, deleted or with an unconfirmed address is e-mailed, nor
 * anyone who switched this group of e-mails off (PO-13).
 */
const deliverable = (user: ReminderRecipient, kind: ReminderKind): boolean =>
  user.emailVerified &&
  active(user) &&
  emailAllowed(`event-reminder-${kind}`, user);

/**
 * Whoever got the place less than 24 hours before the start has just decided
 * and needs no reminder (PO-13); also a place got during the window.
 */
const joinedEarlyEnough = (
  participation: ReminderEvent['participations'][number],
  startsAt: Date,
): boolean =>
  (participation.approvedAt ?? participation.createdAt).getTime() <=
  startsAt.getTime() - PARTICIPANT_REMINDER_HOURS * HOUR;

/** How many people are still needed to reach the minimum; 0 once reached. */
export const missingToMin = (event: ReminderEvent): number =>
  Math.max(0, event.minParticipants - event.participations.length);

/**
 * Who gets what for this event right now. Only a published event; the
 * maximum plays no role (it may become optional, #425). The organizer gets
 * no participant reminder for their own event, only the overview, and only
 * while the minimum isn't reached. A participant gets the upozornění in the
 * centre whatever their e-mail settings (PO-13), the e-mail only when it may
 * go to them.
 */
export function eventReminders(
  event: ReminderEvent,
  now: Date,
): EventReminder[] {
  if (event.status !== 'published' || event.startsAt <= now) return [];
  const reminders: EventReminder[] = [];
  if (isDue(event.startsAt, PARTICIPANT_REMINDER_HOURS, now)) {
    for (const participation of event.participations) {
      const { user } = participation;
      if (
        user.id === event.organizerUserId ||
        !active(user) ||
        !joinedEarlyEnough(participation, event.startsAt)
      ) {
        continue;
      }
      reminders.push({
        kind: 'participant-in-app',
        userId: user.id,
        email: user.email,
      });
      if (deliverable(user, 'participant')) {
        reminders.push({
          kind: 'participant',
          userId: user.id,
          email: user.email,
        });
      }
    }
  }
  const overview = organizerOverviewDue(event.startsAt, now);
  if (
    overview &&
    missingToMin(event) > 0 &&
    deliverable(event.organizer, overview)
  ) {
    reminders.push({
      kind: overview,
      userId: event.organizerUserId,
      email: event.organizer.email,
    });
  }
  return reminders;
}

/**
 * One log row per kind, event, user and start: a reminder is sent once even
 * across restarts, but an event moved to another date reminds again.
 */
export const eventReminderKey = (
  event: Pick<ReminderEvent, 'id' | 'startsAt'>,
  reminder: Pick<EventReminder, 'kind' | 'userId'>,
): string =>
  `event-reminder:${reminder.kind}:${event.id}:${reminder.userId}:${event.startsAt.toISOString()}`;

/** „1 člověk“, „2 lidé“, „5 lidí“ (with „chybí“, as the issue words it). */
export const peopleCount = (count: number): string =>
  count === 1
    ? '1 člověk'
    : count >= 2 && count <= 4
      ? `${count} lidé`
      : `${count} lidí`;

/** „dnes“, „zítra“, „pozítří“ by the Prague calendar, else the date. */
export const relativeDay = (startsAt: Date, now: Date): string => {
  const days = Math.round(
    (Date.parse(pragueDayOf(startsAt)) - Date.parse(pragueDayOf(now))) /
      (24 * HOUR),
  );
  if (days === 0) return 'dnes';
  if (days === 1) return 'zítra';
  if (days === 2) return 'pozítří';
  return formatWhen(startsAt);
};

const eventUrl = (frontendUrl: string, eventId: string, tail = ''): string =>
  new URL(
    `/akce/${encodeURIComponent(eventId)}${tail}`,
    frontendUrl,
  ).toString();

const capitalized = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);

const startTime = new Intl.DateTimeFormat('cs-CZ', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Europe/Prague',
});

/**
 * „Zítra v 18:30: {akce} · {místo}“ (PO-13): the e-mail's subject and the
 * upozornění in the centre. „Dnes“ for an event soon after midnight.
 */
export const participantReminderLine = (
  event: Pick<ReminderEvent, 'title' | 'startsAt' | 'address'>,
  now: Date,
): string =>
  `${capitalized(relativeDay(event.startsAt, now))} v ${startTime.format(event.startsAt)}: ${event.title} · ${event.address}`;

/** The participant's reminder in the centre (PO-13); it leads to the event. */
export const composeParticipantReminderInApp = (
  event: Pick<ReminderEvent, 'id' | 'title' | 'startsAt' | 'address'>,
  now: Date,
): InAppMessage => ({
  type: 'participant_reminder',
  targetType: 'event',
  targetId: event.id,
  text: participantReminderLine(event, now),
});

/** The participant's reminder: subject „Zítra v 18:30: {akce} · {místo}“, when, where, the event page. */
export function composeParticipantReminder(
  event: Pick<
    ReminderEvent,
    'id' | 'title' | 'startsAt' | 'endsAt' | 'address'
  >,
  now: Date,
  frontendUrl: string,
): ComposedMessage {
  const day = relativeDay(event.startsAt, now);
  const title = `„${event.title}“`;
  return {
    subject: participantReminderLine(event, now),
    email: {
      preview: `Akce ${title} je ${day}. Máš na ní místo.`,
      heading: `${capitalized(day)} je akce ${event.title}`,
      paragraphs: [
        `Připomínáme, že máš místo na akci ${title}.`,
        'Když nemůžeš přijít, odhlas se, ať se místo uvolní pro někoho dalšího.',
      ],
      details: [
        { label: 'Termín', value: formatRange(event.startsAt, event.endsAt) },
        { label: 'Místo', value: event.address },
      ],
      quote: null,
      action: { label: 'Zobrazit akci', url: eventUrl(frontendUrl, event.id) },
    },
  };
}

/**
 * The organizer's overview: how many are missing to the minimum, the link to
 * share (the event page, which has „Sdílet“), and the management page to
 * cancel. „Topovat“ (B-073, #69) only once topping exists (`TOPPING_ENABLED`).
 */
export function composeOrganizerOverview(
  event: ReminderEvent,
  now: Date,
  frontendUrl: string,
  toppingEnabled: boolean,
): ComposedMessage {
  const missing = peopleCount(missingToMin(event));
  const title = `„${event.title}“`;
  const day = relativeDay(event.startsAt, now);
  const management = eventUrl(frontendUrl, event.id, '/sprava');
  return {
    subject: `Do minima chybí ${missing}: ${event.title}`,
    email: {
      preview: `Akce ${title} je ${day} a do minima chybí ${missing}.`,
      heading: `Do minima chybí ${missing}`,
      paragraphs: [
        `Akce ${title} je ${day} a do minima ještě chybí ${missing}.`,
        'Pošli odkaz na akci kamarádům nebo ho sdílej ve skupině. Když se akce konat nebude, zruš ji včas, ať to účastníci vědí.',
      ],
      details: [
        { label: 'Termín', value: formatRange(event.startsAt, event.endsAt) },
        {
          label: 'Obsazenost',
          value: `${event.participations.length} z minima ${event.minParticipants}`,
        },
      ],
      quote: null,
      action: { label: 'Sdílet odkaz', url: eventUrl(frontendUrl, event.id) },
      links: [
        ...(toppingEnabled ? [{ label: 'Topovat akci', url: management }] : []),
        { label: 'Zrušit akci', url: management },
      ],
    },
  };
}
