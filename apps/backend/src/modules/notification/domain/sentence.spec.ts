import {
  composeOrganizerOverviewInApp,
  composeOrganizerReminderInApp,
  composeParticipantReminderInApp,
} from './event-reminder';
import {
  composeAnnouncementInApp,
  composeEventInApp,
  composeEventMessageInApp,
  composeFriendInApp,
  composeGroupDeactivatedInApp,
  composeGroupInviteJoinedInApp,
  composeGroupMemberRemovedInApp,
  composeGroupRequestInApp,
  composePromotionInApp,
  composeRatingInApp,
  composeSaverInApp,
  InAppMessage,
} from './in-app';
import { EventNotification, NotifiedEvent } from './notification';
import { joinSentences, readSentence, TextPart } from './sentence';

// a title with quotes of its own: the bold must not stop at the first of them
const title = 'Večer „na slepo“ s deskovkami';
const startsAt = new Date('2026-11-11T17:00:00.000Z');
const now = new Date('2026-11-10T10:00:00.000Z');
const event = { id: 'e1', title, startsAt } as NotifiedEvent;
const group = { id: 'g1', name: title } as never;
const jana = { id: 'u2', name: 'Jana Nováková' };
const reminded = {
  id: 'e1',
  title: 'Florbal v Karlíně',
  startsAt,
  address: 'Hala Karlín, Praha 8',
  visibility: 'public',
  participations: [],
  minParticipants: 4,
  maxParticipants: 8,
  offAppCount: 0,
  pendingRequests: 2,
} as never;

const ofEvent = (
  notification: Record<string, unknown>,
  person: { name: string } | null = null,
): InAppMessage =>
  composeEventInApp(
    { eventId: 'e1', ...notification } as unknown as EventNotification,
    event,
    person,
  );
const ofFriend = (notification: Record<string, unknown>): InAppMessage =>
  composeFriendInApp(notification as never, jana);
const ofRequest = (
  notification: Record<string, unknown>,
  person: { name: string } | null = null,
): InAppMessage =>
  composeGroupRequestInApp(notification as never, group, person);
const change = { when: {}, place: null, price: null };

/** Every sentence the app composes, with what is bold in it. */
const SENTENCES: [string, InAppMessage, string[]][] = [
  [
    'a request to an event',
    ofEvent({ type: 'request-received', applicantId: 'u2' }, jana),
    [jana.name, title],
  ],
  [
    'a sign-up',
    ofEvent({ type: 'participant-joined', participantId: 'u2' }, jana),
    [jana.name, title],
  ],
  [
    'a sign-out',
    ofEvent({ type: 'participant-left', participantId: 'u2' }, jana),
    [jana.name, title],
  ],
  [
    'a place the group took',
    ofEvent(
      { type: 'participant-left', participantId: 'u2', reason: 'removed' },
      jana,
    ),
    [jana.name, title],
  ],
  ['a removal', ofEvent({ type: 'participant-removed' }), [title]],
  ...(['approved', 'rejected', 'expired'] as const).map(
    (outcome): [string, InAppMessage, string[]] => [
      `a request ${outcome}`,
      ofEvent({ type: 'request-decided', outcome }),
      [title],
    ],
  ),
  ['a change', ofEvent({ type: 'event-changed', change }), [title]],
  ['a cancellation', ofEvent({ type: 'event-cancelled' }), [title]],
  [
    'a hidden event to its participants',
    ofEvent({ type: 'event-hidden-participants' }),
    [title],
  ],
  ['a freed place', ofEvent({ type: 'place-freed' }), [title]],
  [
    'another date',
    ofEvent({ type: 'event-repeated' }, jana),
    [jana.name, title],
  ],
  [
    'a change of a saved event',
    composeSaverInApp({ type: 'event-changed', change } as never, event),
    [title],
  ],
  [
    'a cancelled saved event',
    composeSaverInApp({ type: 'event-cancelled' } as never, event),
    [title],
  ],
  [
    'a request to a group',
    ofRequest({ type: 'group-join-request', applicantId: 'u2' }, jana),
    [jana.name, title],
  ],
  ...(['approved', 'rejected', 'admin', 'ended'] as const).map(
    (outcome): [string, InAppMessage, string[]] => [
      `a group request ${outcome}`,
      ofRequest({ type: 'group-request-decided', outcome }),
      [title],
    ],
  ),
  [
    'a new member through an invite',
    composeGroupInviteJoinedInApp({ userId: 'u2' } as never, group, jana),
    [jana.name, title],
  ],
  ...(['removed', 'blocked'] as const).map(
    (outcome): [string, InAppMessage, string[]] => [
      `a member ${outcome}`,
      composeGroupMemberRemovedInApp({ outcome } as never, group),
      [title],
    ],
  ),
  ['a group deactivated', composeGroupDeactivatedInApp(group), [title]],
  ['a friendship request', ofFriend({ type: 'friend-request' }), [jana.name]],
  ['a new friend', ofFriend({ type: 'friend-accepted' }), [jana.name]],
  ...(['requested', 'friends', null] as const).map(
    (friendship): [string, InAppMessage, string[]] => [
      `joined by my invite, friendship ${friendship}`,
      ofFriend({ type: 'friend-invite-joined', friendship }),
      [jana.name],
    ],
  ),
  ...(['event-rated', 'participant-rated'] as const).map(
    (type): [string, InAppMessage, string[]] => [
      type,
      composeRatingInApp({ type } as never, { id: 'e1', title }),
      [title],
    ],
  ),
  [
    'a promotion',
    composePromotionInApp({ id: 'e1', title, startsAt }),
    [title],
  ],
  [
    'the participant’s reminder',
    composeParticipantReminderInApp(reminded, now),
    ['Florbal v Karlíně'],
  ],
  [
    'the participant’s reminder of a title with a dot in it',
    composeParticipantReminderInApp(
      { ...(reminded as object), title: 'Jóga · začátečníci' } as never,
      now,
    ),
    ['Jóga · začátečníci'],
  ],
  [
    'the organizer’s reminder',
    composeOrganizerReminderInApp(reminded, now),
    ['Florbal v Karlíně'],
  ],
  [
    'the overview below the minimum',
    composeOrganizerOverviewInApp(reminded, now),
    ['Florbal v Karlíně'],
  ],
];

const bold = (parts: TextPart[]): string[] =>
  parts.filter((part) => part.isStrong).map((part) => part.text);
const whole = (parts: TextPart[]): string =>
  parts.map((part) => part.text).join('');

describe('readSentence (#794)', () => {
  it.each(SENTENCES)(
    '%s: the names are bold, the words stay as they were sent',
    (_, { type, text }, names) => {
      const { parts, name } = readSentence(type, text);
      expect(bold(parts)).toEqual(names);
      expect(whole(parts)).toBe(text);
      expect(name).toBe(names.includes(jana.name) ? jana.name : null);
    },
  );

  it.each([
    [
      'event_message' as const,
      composeEventMessageInApp({
        event: { id: 'e1', title: 'Florbal' },
        subject: 'Hraje se „na malé“',
      } as never),
    ],
    [
      'group_announcement' as const,
      composeAnnouncementInApp({
        group: { id: 'g1', name: 'Florbal' },
        subject: 'Změna: „malá“ hala',
      } as never),
    ],
    [
      'event_hidden_organizer' as const,
      composeEventInApp(
        {
          type: 'event-hidden',
          eventId: 'e1',
          reason: 'Popis „reklama“.\nDruhý řádek',
        } as never,
        { ...event, title: 'Florbal' },
        null,
      ),
    ],
  ])('%s: quotes in the subject or the reason are not bold', (type, sent) => {
    const { parts } = readSentence(type, sent.text);
    expect(bold(parts)).toEqual(['Florbal']);
    expect(whole(parts)).toBe(sent.text);
  });

  it('somebody gone has no name to show', () => {
    const { text } = ofEvent({
      type: 'participant-joined',
      participantId: 'u2',
    });
    const { name, parts } = readSentence('participant_joined', text);
    expect(name).toBeNull();
    expect(bold(parts)).toEqual([title]);
  });

  it('an older wording it doesn’t know stays plain and whole', () => {
    expect(readSentence('participant_joined', 'Jana se přidala.')).toEqual({
      name: null,
      parts: [{ text: 'Jana se přidala.', isStrong: false }],
      template: null,
    });
  });
});

describe('joinSentences (#794)', () => {
  const people = ['Martin Dvořák', 'Jana N.', 'Petr', 'Eva', 'Tom', 'Ola'];
  const join = (
    type: InAppMessage['type'],
    texts: string[],
    ids: (string | null)[] = texts.map((_, i) => `u${i}`),
  ): TextPart[] =>
    joinSentences(
      texts.map((text, i) => ({
        ...readSentence(type, text),
        personId: ids[i],
      })),
    );
  const joined = (count: number): string[] =>
    people.slice(0, count).map((name) => `${name} jde na akci „Nohejbal“.`);

  it.each([
    [1, 'Martin Dvořák jde na akci „Nohejbal“.'],
    [2, 'Martin Dvořák a Jana N. jdou na akci „Nohejbal“.'],
    [3, 'Martin Dvořák a další 2 jdou na akci „Nohejbal“.'],
    [5, 'Martin Dvořák a další 4 jdou na akci „Nohejbal“.'],
    [6, 'Martin Dvořák a dalších 5 jdou na akci „Nohejbal“.'],
  ])('%i people', (count, text) => {
    expect(whole(join('participant_joined', joined(count)))).toBe(text);
  });

  it('two names are bold each, more of them as one', () => {
    expect(bold(join('participant_joined', joined(2)))).toEqual([
      'Martin Dvořák',
      'Jana N.',
      'Nohejbal',
    ]);
    expect(bold(join('participant_joined', joined(3)))).toEqual([
      'Martin Dvořák a další 2',
      'Nohejbal',
    ]);
  });

  it('someone who did it twice counts once, two of the same name count twice', () => {
    const twice = ['Jana jde na akci „X“.', 'Jana jde na akci „X“.'];
    expect(whole(join('participant_joined', twice, ['u1', 'u1']))).toBe(
      'Jana jde na akci „X“.',
    );
    expect(whole(join('participant_joined', twice, ['u1', 'u2']))).toBe(
      'Jana a Jana jdou na akci „X“.',
    );
  });

  it.each([
    [
      'participant_left' as const,
      (name: string): string => `${name} už na akci „X“ nejde.`,
      'A a B už na akci „X“ nejdou.',
    ],
    [
      'participant_left' as const,
      (name: string): string =>
        `${name}: přihlášku na akci „X“ odebrala správa skupiny.`,
      'A a B: přihlášky na akci „X“ odebrala správa skupiny.',
    ],
    [
      'request_received' as const,
      (name: string): string => `${name} se chce zúčastnit akce „X“.`,
      'A a B se chtějí zúčastnit akce „X“.',
    ],
    [
      'group_join_request' as const,
      (name: string): string => `${name} chce do skupiny „X“.`,
      'A a B chtějí do skupiny „X“.',
    ],
    [
      'group_invite_joined' as const,
      (name: string): string => `${name} je nově ve skupině „X“ přes pozvánku.`,
      'A a B jsou nově ve skupině „X“ přes pozvánku.',
    ],
  ])('%s in the plural', (type, say, text) => {
    expect(whole(join(type, [say('A'), say('B')]))).toBe(text);
  });

  it.each([
    [2, 'Tvoje akce „X“ má 2 nová hodnocení.'],
    [5, 'Tvoje akce „X“ má 5 nových hodnocení.'],
  ])('%i ratings', (count, text) => {
    const same = Array<string>(count).fill('Tvoje akce „X“ má nové hodnocení.');
    expect(
      whole(
        join(
          'event_rated',
          same,
          same.map(() => null),
        ),
      ),
    ).toBe(text);
  });
});
