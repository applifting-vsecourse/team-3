import {
  Headcount,
  missingToMinimum,
  takenPlaces,
} from '@/modules/event/domain/capacity';
import { pragueDayOf } from '@/modules/event/domain/prague-day';
import {
  isPromotionRunning,
  PROMOTION_RADIUS_KM,
  promotionRefusal,
} from '@/modules/premium/domain/promotion';
import { toppingRefusal } from '@/modules/premium/domain/topping';
import { emailAllowed, EmailPreferences } from './email-preferences';
import { formatRange, formatWhen } from './format-when';
import { InAppMessage } from './in-app';
import { ComposedMessage } from './messages';

/**
 * Scheduled e-mails before an event (#405, B-043): the participants'
 * reminder a day before, the organizer's „Zítra pořádáš“ a day before (#552),
 * and the organizer's overview 48 and 24 hours before while the event is
 * short of its minimum (instead of „Zítra pořádáš“ at 24 hours). Both of the
 * organizer's count the requests still waiting (#465). Pure: the repository supplies the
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
  /** Members-only events are not shared, so their reminder invites nobody (#552). */
  visibility: 'public' | 'private' | 'members';
  /** Topped until then (#69); the overview offers topping only when it would work. */
  promotedUntil: Date | null;
  /** Its promotions not given back (#104); the overview offers promoting only when it would work. */
  promotions: { startsAt: Date; endsAt: Date; refundedAt: Date | null }[];
  minParticipants: number;
  /** People going outside the app (#556): with the approved they are the occupancy. */
  offAppCount: number;
  /** null = no limit; only shown in the organizer's reminder (#552). */
  maxParticipants: number | null;
  organizerUserId: string;
  organizer: ReminderRecipient;
  /**
   * Requests still waiting for the organizer (#465): after the start they
   * can't be decided, so the organizer's reminders count them.
   */
  pendingRequests: number;
  /**
   * Approved participations only; they and `offAppCount` are the occupancy (B-020).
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
 * retry of the other. The same pair `organizer` / `organizer-in-app` is the
 * organizer's „Zítra pořádáš“ (#552), and `organizer-48h` / `organizer-48h-in-app`
 * and `organizer-24h` / `organizer-24h-in-app` the overview below the
 * minimum: the centre gets it whatever the e-mail switch (#552).
 */
export type ReminderKind =
  | 'participant'
  | 'participant-in-app'
  | 'organizer'
  | 'organizer-in-app'
  | 'organizer-48h'
  | 'organizer-24h'
  | 'organizer-48h-in-app'
  | 'organizer-24h-in-app';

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
  missingToMinimum(event.minParticipants, headcount(event));

const headcount = (
  event: Pick<ReminderEvent, 'participations' | 'offAppCount'>,
): Headcount => ({
  approvedCount: event.participations.length,
  offAppCount: event.offAppCount,
});

/**
 * Who gets what for this event right now. Only a published event; the
 * maximum plays no role (it may become optional, #425). The organizer gets
 * no participant reminder for their own event, even when signed up for it
 * (#552): a day before they get „Zítra pořádáš“ once the minimum is reached,
 * else the overview instead. Whoever gets an upozornění in the centre gets it
 * whatever their e-mail settings (PO-13), the e-mail only when it may go to
 * them.
 *
 * `unavailable` are the event's send-log keys already sent or in progress:
 * a day before the organizer gets either the overview or „Zítra pořádáš“,
 * never both, even when the occupancy crosses the minimum in between (#552).
 */
export function eventReminders(
  event: ReminderEvent,
  now: Date,
  unavailable: ReadonlySet<string> = new Set(),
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
  const organizer = event.organizer;
  const done = (kind: ReminderKind): boolean =>
    unavailable.has(
      eventReminderKey(event, { kind, userId: event.organizerUserId }),
    );
  if (overview && missingToMin(event) > 0) {
    if (
      active(organizer) &&
      !(
        overview === 'organizer-24h' &&
        (done('organizer') || done('organizer-in-app'))
      )
    ) {
      reminders.push({
        kind: `${overview}-in-app`,
        userId: event.organizerUserId,
        email: organizer.email,
      });
      if (deliverable(organizer, overview)) {
        reminders.push({
          kind: overview,
          userId: event.organizerUserId,
          email: organizer.email,
        });
      }
    }
  } else if (
    isDue(event.startsAt, PARTICIPANT_REMINDER_HOURS, now) &&
    active(organizer) &&
    !done('organizer-24h') &&
    !done('organizer-24h-in-app')
  ) {
    reminders.push({
      kind: 'organizer-in-app',
      userId: event.organizerUserId,
      email: organizer.email,
    });
    if (deliverable(organizer, 'organizer')) {
      reminders.push({
        kind: 'organizer',
        userId: event.organizerUserId,
        email: organizer.email,
      });
    }
  }
  return reminders;
}

/**
 * One log row per kind, event, user and Prague day of the start: a reminder is
 * sent once even across restarts, and an event moved to another date reminds
 * again — but a start moved by a few minutes on the same day doesn't, its
 * people heard of it in „Akce se změnila“ (QA-A169).
 */
export const eventReminderKey = (
  event: Pick<ReminderEvent, 'id' | 'startsAt'>,
  reminder: Pick<EventReminder, 'kind' | 'userId'>,
): string =>
  `event-reminder:${reminder.kind}:${event.id}:${reminder.userId}:${pragueDayOf(event.startsAt)}`;

/** „1 člověk“, „2 lidé“, „5 lidí“ (with „chybí“, as the issue words it). */
export const peopleCount = (count: number): string =>
  count === 1
    ? '1 člověk'
    : count >= 2 && count <= 4
      ? `${count} lidé`
      : `${count} lidí`;

/** „čeká 1 žádost“, „čekají 2 žádosti“, „čeká 5 žádostí“ (#465). */
export const waitingRequests = (count: number): string =>
  count === 1
    ? 'čeká 1 žádost'
    : count >= 2 && count <= 4
      ? `čekají ${count} žádosti`
      : `čeká ${count} žádostí`;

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

/** Under the participant's reminder, except for a members-only event (#552). */
export const INVITE_FRIEND = 'Chceš na akci jít i s kamarádem? Pozvi ho.';

const invitesFriend = (event: Pick<ReminderEvent, 'visibility'>): boolean =>
  event.visibility !== 'members';

/**
 * The participant's reminder in the centre (PO-13); it leads to the event,
 * whose detail has „Sdílet“ for the invitation (#552).
 */
export const composeParticipantReminderInApp = (
  event: Pick<
    ReminderEvent,
    'id' | 'title' | 'startsAt' | 'address' | 'visibility'
  >,
  now: Date,
): InAppMessage => ({
  type: 'participant_reminder',
  targetType: 'event',
  targetId: event.id,
  text: invitesFriend(event)
    ? `${participantReminderLine(event, now)}. ${INVITE_FRIEND}`
    : participantReminderLine(event, now),
});

/** The participant's reminder: subject „Zítra v 18:30: {akce} · {místo}“, when, where, the event page. */
export function composeParticipantReminder(
  event: Pick<
    ReminderEvent,
    'id' | 'title' | 'startsAt' | 'endsAt' | 'address' | 'visibility'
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
      // the link the detail's „Sdílet“ shares (#552)
      links: invitesFriend(event)
        ? [{ label: INVITE_FRIEND, url: eventUrl(frontendUrl, event.id) }]
        : [],
    },
  };
}

/**
 * „5 z 8“, or „5“ without a maximum: the places taken, people outside the app
 * (#556) included, as on the event's detail.
 */
export const occupancy = (
  event: Pick<
    ReminderEvent,
    'participations' | 'maxParticipants' | 'offAppCount'
  >,
): string => {
  const taken = takenPlaces(headcount(event));
  return event.maxParticipants === null
    ? `${taken}`
    : `${taken} z ${event.maxParticipants}`;
};

/**
 * „Zítra pořádáš: {akce}“ (#552): the e-mail's subject and heading. „Dnes“
 * for an event soon after midnight.
 */
export const organizerReminderLine = (
  event: Pick<ReminderEvent, 'title' | 'startsAt'>,
  now: Date,
): string =>
  `${capitalized(relativeDay(event.startsAt, now))} pořádáš: ${event.title}`;

/**
 * Requests left undecided expire at the start (#465), so the organizer's
 * reminders say how many wait: „ · čekají 2 žádosti“ in the centre, whose
 * click leads to the detail with „Vyřídit žádosti (N)“; in the e-mail a row,
 * a sentence and a link to the requests in „Správa akce“ (#557).
 */
const pendingSuffix = (
  event: Pick<ReminderEvent, 'pendingRequests'>,
): string =>
  event.pendingRequests > 0
    ? ` · ${waitingRequests(event.pendingRequests)}`
    : '';

const pendingDetails = (
  event: Pick<ReminderEvent, 'pendingRequests'>,
): { label: string; value: string }[] =>
  event.pendingRequests > 0
    ? [{ label: 'Čekající žádosti', value: `${event.pendingRequests}` }]
    : [];

export const PENDING_REQUESTS_PARAGRAPH =
  'Vyřiď čekající žádosti o účast do začátku akce, potom už to nepůjde.';

const pendingParagraphs = (
  event: Pick<ReminderEvent, 'pendingRequests'>,
): string[] => (event.pendingRequests > 0 ? [PENDING_REQUESTS_PARAGRAPH] : []);

const pendingLinks = (
  event: Pick<ReminderEvent, 'id' | 'pendingRequests'>,
  frontendUrl: string,
): { label: string; url: string }[] =>
  event.pendingRequests > 0
    ? [
        {
          label: 'Vyřídit žádosti',
          // the requests in the detail's „Správa akce“ (#557), as „Nová žádost o účast“
          url: eventUrl(frontendUrl, event.id, '#zadosti'),
        },
      ]
    : [];

/** The organizer's reminder in the centre (#552); it leads to the event. */
export const composeOrganizerReminderInApp = (
  event: Pick<
    ReminderEvent,
    | 'id'
    | 'title'
    | 'startsAt'
    | 'address'
    | 'participations'
    | 'maxParticipants'
    | 'offAppCount'
    | 'pendingRequests'
  >,
  now: Date,
): InAppMessage => ({
  type: 'organizer_reminder',
  targetType: 'event',
  targetId: event.id,
  text: `${organizerReminderLine(event, now)} · v ${startTime.format(event.startsAt)} · ${event.address} · obsazenost ${occupancy(event)}${pendingSuffix(event)}`,
});

/**
 * The overview below the minimum in the centre (#552), 48 and 24 hours
 * before: „Do minima chybí 2 lidé: {akce} · v 18:00 · Zítra“. The same type
 * as „Zítra pořádáš“: both are the organizer's reminder before the event and
 * lead to it; only the text differs.
 */
export const composeOrganizerOverviewInApp = (
  event: ReminderEvent,
  now: Date,
): InAppMessage => {
  const day = relativeDay(event.startsAt, now);
  const when = day === 'pozítří' ? 'za 2 dny' : capitalized(day);
  return {
    type: 'organizer_reminder',
    targetType: 'event',
    targetId: event.id,
    text: `Do minima chybí ${peopleCount(missingToMin(event))}: ${event.title} · v ${startTime.format(event.startsAt)} · ${when}${pendingSuffix(event)}`,
  };
};

/**
 * The organizer's reminder a day before (#552), once the minimum is reached:
 * when, where, how full, the event page and its management.
 */
export function composeOrganizerReminder(
  event: ReminderEvent,
  now: Date,
  frontendUrl: string,
): ComposedMessage {
  const day = relativeDay(event.startsAt, now);
  const title = `„${event.title}“`;
  return {
    subject: organizerReminderLine(event, now),
    email: {
      preview: `Akce ${title} je ${day} a pořádáš ji ty.`,
      heading: organizerReminderLine(event, now),
      paragraphs: [
        `Připomínáme, že ${day} pořádáš akci ${title}.`,
        ...pendingParagraphs(event),
        'Kdyby se něco změnilo, napiš účastníkům ve správě akce, ať o tom vědí.',
      ],
      details: [
        { label: 'Termín', value: formatRange(event.startsAt, event.endsAt) },
        { label: 'Místo', value: event.address },
        { label: 'Obsazenost', value: occupancy(event) },
        ...pendingDetails(event),
      ],
      quote: null,
      action: { label: 'Zobrazit akci', url: eventUrl(frontendUrl, event.id) },
      links: [
        ...pendingLinks(event, frontendUrl),
        {
          label: 'Správa akce',
          // the management is a section of the detail (#557), no page of its own
          url: eventUrl(frontendUrl, event.id, '#sprava'),
        },
      ],
    },
  };
}

/**
 * The organizer's overview: how many are missing to the minimum, the link to
 * share (the event page, which has „Sdílet“), and the detail again to
 * cancel (#557). With the paid plan on (`PREMIUM_ENABLED`, #354):
 *
 * - „Sdílet odkaz“ stays the button: the one next step of an event missing people
 *   (DESIGN.md, Management pages), free and for everyone.
 * - „Propagovat akci“ (#104) is a link when the event could be promoted
 *   (`promotionRefusal`, US-15's case); the detail opens its dialog on the
 *   promotion tab (`?propagovat=1`).
 * - „Topovat akci“ (#69, PO 29. 11.) stays a link when the event could be
 *   topped (`toppingRefusal`: public, not topped now), `?topovat=1`.
 *
 * One primary button always; a members-only or link-only event has neither paid link.
 */
export function composeOrganizerOverview(
  event: ReminderEvent,
  now: Date,
  frontendUrl: string,
  isPremiumEnabled: boolean,
): ComposedMessage {
  const missing = peopleCount(missingToMin(event));
  const title = `„${event.title}“`;
  const day = relativeDay(event.startsAt, now);
  // Upravit and Zrušit akci are in the detail's action panel, not in its „Správa akce“
  // section (#557), and the panel has no anchor: the detail itself
  const detail = eventUrl(frontendUrl, event.id);
  const share = { label: 'Sdílet odkaz', url: detail };
  const offersTopping =
    isPremiumEnabled &&
    toppingRefusal(event, event.organizerUserId, now) === null;
  const offersPromotion =
    isPremiumEnabled &&
    promotionRefusal(
      { ...event, approvedCount: event.participations.length },
      event.promotions.some((promotion) => isPromotionRunning(promotion, now)),
      event.organizerUserId,
      now,
    ) === null;
  return {
    subject: `Do minima chybí ${missing}: ${event.title}`,
    email: {
      preview: `Akce ${title} je ${day} a do minima chybí ${missing}.`,
      heading: `Do minima chybí ${missing}`,
      paragraphs: [
        `Akce ${title} je ${day} a do minima ještě chybí ${missing}.`,
        // approving the requests may make up the missing people: before the advice to cancel
        ...pendingParagraphs(event),
        offersPromotion
          ? `Pošli odkaz na akci kamarádům nebo ho sdílej ve skupině. Můžeš ji taky propagovat: ukážeme ji lidem, kteří mají její aktivitu v zájmech a bydlí do ${PROMOTION_RADIUS_KM} km. Když se akce konat nebude, zruš ji včas, ať to účastníci vědí.`
          : 'Pošli odkaz na akci kamarádům nebo ho sdílej ve skupině. Když se akce konat nebude, zruš ji včas, ať to účastníci vědí.',
      ],
      details: [
        { label: 'Termín', value: formatRange(event.startsAt, event.endsAt) },
        {
          label: 'Obsazenost',
          value: occupancyOfMin(event),
        },
        ...pendingDetails(event),
      ],
      quote: null,
      action: share,
      links: [
        ...pendingLinks(event, frontendUrl),
        // the detail opens its dialog on the promotion tab on `?propagovat=1` (#104)
        ...(offersPromotion
          ? [
              {
                label: 'Propagovat akci',
                url: eventUrl(frontendUrl, event.id, '?propagovat=1'),
              },
            ]
          : []),
        // the detail opens the topping dialog on `?topovat=1` (#69)
        ...(offersTopping
          ? [
              {
                label: 'Topovat akci',
                url: eventUrl(frontendUrl, event.id, '?topovat=1'),
              },
            ]
          : []),
        { label: 'Zrušit akci', url: detail },
      ],
    },
  };
}

/** „3 z minima 6“, with the people off the app (#556): „5 z minima 6 (2 mimo aplikaci)“. */
function occupancyOfMin(event: ReminderEvent): string {
  const counts = headcount(event);
  const offApp =
    counts.offAppCount > 0 ? ` (${counts.offAppCount} mimo aplikaci)` : '';
  return `${takenPlaces(counts)} z minima ${event.minParticipants}${offApp}`;
}
