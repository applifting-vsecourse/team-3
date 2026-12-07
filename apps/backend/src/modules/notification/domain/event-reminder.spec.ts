import {
  reminderEvent,
  reminderParticipation,
  reminderUser,
} from '@/modules/notification/testing/event-reminder.fixture';
import {
  composeOrganizerOverview,
  composeOrganizerOverviewInApp,
  composeOrganizerReminder,
  composeOrganizerReminderInApp,
  composeParticipantReminder,
  composeParticipantReminderInApp,
  eventReminderKey,
  eventReminders,
  isDue,
  occupancy,
  organizerOverviewDue,
  PENDING_REQUESTS_PARAGRAPH,
  peopleCount,
  relativeDay,
  ReminderEvent,
  waitingRequests,
} from './event-reminder';

const HOUR = 3600_000;
const start = reminderEvent().startsAt;
const before = (hours: number, ms = 0): Date =>
  new Date(start.getTime() - hours * HOUR + ms);
const sent = (event: ReminderEvent, now: Date): string[] =>
  eventReminders(event, now).map(({ kind, userId }) => `${kind}:${userId}`);

describe('when reminders are due', () => {
  it.each([
    [24, 0, true],
    [24, -1, false],
    [20, -1, true],
    [20, 0, false],
  ])('%s h before the start (%s ms): %s', (hours, ms, due) => {
    expect(isDue(start, 24, before(hours, ms))).toBe(due);
  });

  it('the organizer windows are 48–44 and 24–20 hours before, never both', () => {
    expect(organizerOverviewDue(start, before(48))).toBe('organizer-48h');
    expect(organizerOverviewDue(start, before(44, -1))).toBe('organizer-48h');
    expect(organizerOverviewDue(start, before(44))).toBeNull();
    expect(organizerOverviewDue(start, before(30))).toBeNull();
    expect(organizerOverviewDue(start, before(24))).toBe('organizer-24h');
    expect(organizerOverviewDue(start, before(20))).toBeNull();
  });
});

describe('who gets a reminder', () => {
  it('a day before: approved participants (centre and e-mail) and the organizer short of the minimum', () => {
    expect(sent(reminderEvent(), before(23))).toEqual([
      'participant-in-app:alice',
      'participant:alice',
      'participant-in-app:bob',
      'participant:bob',
      'organizer-24h-in-app:organizer',
      'organizer-24h:organizer',
    ]);
  });

  it('the people off the app (#556) count to the minimum: reached, no overview', () => {
    // 2 approved + 2 off the app of a minimum of 4
    // reached: the participants' reminders and the organizer's „Zítra pořádáš“ (#552)
    expect(sent({ ...reminderEvent(), offAppCount: 2 }, before(23))).toEqual([
      'participant-in-app:alice',
      'participant:alice',
      'participant-in-app:bob',
      'participant:bob',
      'organizer-in-app:organizer',
      'organizer:organizer',
    ]);
    expect(sent({ ...reminderEvent(), offAppCount: 2 }, before(47))).toEqual(
      [],
    );
    // 2 + 1 of 4: still short, the overview goes
    expect(sent({ ...reminderEvent(), offAppCount: 1 }, before(47))).toEqual([
      'organizer-48h-in-app:organizer',
      'organizer-48h:organizer',
    ]);
  });

  it('two days before: only the organizer overview', () => {
    expect(sent(reminderEvent(), before(47))).toEqual([
      'organizer-48h-in-app:organizer',
      'organizer-48h:organizer',
    ]);
  });

  it('nothing between the windows, after the grace or once the event started', () => {
    expect(sent(reminderEvent(), before(30))).toEqual([]);
    expect(sent(reminderEvent(), before(19))).toEqual([]);
    expect(sent(reminderEvent(), before(50))).toEqual([]);
    expect(sent(reminderEvent(), start)).toEqual([]);
  });

  it('once the minimum is reached: no overview, the organizer gets „Zítra pořádáš“ a day before (#552)', () => {
    const event = reminderEvent();
    event.minParticipants = 2;
    expect(sent(event, before(47))).toEqual([]);
    expect(sent(event, before(23))).toEqual([
      'participant-in-app:alice',
      'participant:alice',
      'participant-in-app:bob',
      'participant:bob',
      'organizer-in-app:organizer',
      'organizer:organizer',
    ]);
    expect(sent(event, before(30))).toEqual([]);
    expect(sent(event, before(19))).toEqual([]);
  });

  it('below the minimum the organizer gets only the overview, not „Zítra pořádáš“ (#552)', () => {
    const kinds = sent(reminderEvent(), before(23)).filter((sentTo) =>
      sentTo.endsWith(':organizer'),
    );
    expect(kinds).toEqual([
      'organizer-24h-in-app:organizer',
      'organizer-24h:organizer',
    ]);
  });

  it('never both a day before, even when the occupancy crosses the minimum in between (#552)', () => {
    const key = (
      kind:
        | 'organizer'
        | 'organizer-in-app'
        | 'organizer-24h'
        | 'organizer-24h-in-app',
    ): string =>
      eventReminderKey(reminderEvent(), { kind, userId: 'organizer' });
    // the overview went, then the minimum was reached
    const reached = { ...reminderEvent(), minParticipants: 2 };
    expect(
      sent(reached, before(22)).filter((to) => to.endsWith(':organizer')),
    ).toHaveLength(2);
    // the overview went (by e-mail or only to the centre), then the minimum was reached
    for (const done of [key('organizer-24h'), key('organizer-24h-in-app')]) {
      expect(
        eventReminders(reached, before(22), new Set([done])).filter(
          ({ userId }) => userId === 'organizer',
        ),
      ).toEqual([]);
    }
    // „Zítra pořádáš“ went, then somebody left
    for (const done of [key('organizer'), key('organizer-in-app')]) {
      expect(
        eventReminders(reminderEvent(), before(22), new Set([done])).filter(
          ({ userId }) => userId === 'organizer',
        ),
      ).toEqual([]);
    }
    // the 48-hour overview stays whatever happened a day before
    expect(
      eventReminders(reminderEvent(), before(47), new Set([key('organizer')])),
    ).toEqual([
      expect.objectContaining({ kind: 'organizer-48h-in-app' }),
      expect.objectContaining({ kind: 'organizer-48h' }),
    ]);
  });

  it('a blocked or deleted organizer gets no „Zítra pořádáš“; an unverified address only the centre (#552)', () => {
    const event = { ...reminderEvent(), minParticipants: 2 };
    const organizer = (e: ReminderEvent): string[] =>
      sent(e, before(23)).filter((to) => to.endsWith(':organizer'));
    expect(
      organizer({
        ...event,
        organizer: { ...event.organizer, blockedAt: new Date() },
      }),
    ).toEqual([]);
    expect(
      organizer({
        ...event,
        organizer: { ...event.organizer, deletedAt: new Date() },
      }),
    ).toEqual([]);
    expect(
      organizer({
        ...event,
        organizer: { ...event.organizer, emailVerified: false },
      }),
    ).toEqual(['organizer-in-app:organizer']);
  });

  it.each(['cancelled', 'hidden', 'deleted'] as const)(
    'a %s event gets nothing',
    (status) => {
      const event = { ...reminderEvent(), status };
      expect(sent(event, before(23))).toEqual([]);
      expect(sent(event, before(47))).toEqual([]);
    },
  );

  it('skips blocked and deleted users, who still count to the minimum; an unverified address gets only the centre', () => {
    const event = reminderEvent();
    event.minParticipants = 3;
    event.participations = [
      reminderParticipation({
        ...reminderUser('blocked'),
        blockedAt: new Date(),
      }),
      reminderParticipation({
        ...reminderUser('deleted'),
        deletedAt: new Date(),
      }),
      reminderParticipation({
        ...reminderUser('unverified'),
        emailVerified: false,
      }),
    ];
    // all three count, the minimum is reached: the organizer's „Zítra pořádáš“ (#552)
    expect(sent(event, before(23))).toEqual([
      'participant-in-app:unverified',
      'organizer-in-app:organizer',
      'organizer:organizer',
    ]);
    event.participations = event.participations.slice(0, 2);
    event.minParticipants = 2;
    // the minimum is reached, so only the organizer's „Zítra pořádáš“ (#552)
    expect(sent(event, before(23))).toEqual([
      'organizer-in-app:organizer',
      'organizer:organizer',
    ]);
    event.organizer = { ...event.organizer, blockedAt: new Date() };
    expect(sent(event, before(23))).toEqual([]);
    event.minParticipants = 4;
    expect(sent(event, before(23))).toEqual([]);
  });

  it('an organizer signed up for their own event gets only the overview', () => {
    const event = reminderEvent();
    event.participations.push(reminderParticipation(reminderUser('organizer')));
    expect(sent(event, before(23))).toEqual([
      'participant-in-app:alice',
      'participant:alice',
      'participant-in-app:bob',
      'participant:bob',
      'organizer-24h-in-app:organizer',
      'organizer-24h:organizer',
    ]);
  });

  it('… and once the minimum is reached only „Zítra pořádáš“, never the participant reminder (#552)', () => {
    const event = reminderEvent();
    event.minParticipants = 3;
    event.participations.push(reminderParticipation(reminderUser('organizer')));
    expect(
      sent(event, before(23)).filter((to) => to.endsWith(':organizer')),
    ).toEqual(['organizer-in-app:organizer', 'organizer:organizer']);
  });

  it('does not depend on the maximum', () => {
    const event = { ...reminderEvent(), maxParticipants: null };
    expect(sent(event, before(23))).toHaveLength(6);
  });

  it('skips who got the place less than 24 hours before the start (PO-13)', () => {
    const event = reminderEvent();
    event.minParticipants = 2;
    event.participations = [
      // approved exactly 24 h before: still reminded
      {
        ...reminderParticipation(reminderUser('early')),
        approvedAt: before(24),
      },
      // applied a week ago, approved 23 h before
      {
        ...reminderParticipation(reminderUser('late')),
        approvedAt: before(23),
      },
      // no approvedAt: the sign-up time decides
      {
        ...reminderParticipation(reminderUser('signedUp')),
        approvedAt: null,
        createdAt: before(22),
      },
    ];
    expect(sent(event, before(21))).toEqual([
      'participant-in-app:early',
      'participant:early',
      'organizer-in-app:organizer',
      'organizer:organizer',
    ]);
  });

  it('with „Připomínky akcí“ off: the centre only, the overview too (PO-13, #552)', () => {
    const event = reminderEvent();
    event.participations[0].user.emailReminders = false;
    event.organizer.emailReminders = false;
    expect(sent(event, before(23))).toEqual([
      'participant-in-app:alice',
      'participant-in-app:bob',
      'participant:bob',
      'organizer-24h-in-app:organizer',
    ]);
    expect(sent(event, before(47))).toEqual(['organizer-48h-in-app:organizer']);
  });

  it('an organizer with an unverified address gets the overview only in the centre (#552)', () => {
    const event = reminderEvent();
    event.organizer = { ...event.organizer, emailVerified: false };
    expect(sent(event, before(47))).toEqual(['organizer-48h-in-app:organizer']);
    expect(
      sent(event, before(23)).filter((to) => to.endsWith(':organizer')),
    ).toEqual(['organizer-24h-in-app:organizer']);
  });

  it('a blocked or deleted organizer gets no overview, not even in the centre (#552)', () => {
    for (const organizer of [
      { ...reminderUser('organizer'), blockedAt: new Date() },
      { ...reminderUser('organizer'), deletedAt: new Date() },
    ]) {
      expect(sent({ ...reminderEvent(), organizer }, before(47))).toEqual([]);
    }
  });

  it('with „Připomínky akcí“ off the organizer gets „Zítra pořádáš“ only in the centre (#552)', () => {
    const event = { ...reminderEvent(), minParticipants: 2 };
    event.organizer = { ...event.organizer, emailReminders: false };
    expect(
      sent(event, before(23)).filter((to) => to.endsWith(':organizer')),
    ).toEqual(['organizer-in-app:organizer']);
  });
});

describe('send log key', () => {
  it('is unique per kind, event, user and day of the start; a new date reminds again', () => {
    const event = reminderEvent();
    const reminder = { kind: 'participant', userId: 'alice' } as const;
    expect(eventReminderKey(event, reminder)).toBe(
      'event-reminder:participant:event-1:alice:2026-11-28',
    );
    // 18:00 → 18:15 the same day: the reminder sent already isn't sent again (QA-A169)
    expect(
      eventReminderKey(
        { ...event, startsAt: new Date('2026-11-28T17:15:00Z') },
        reminder,
      ),
    ).toBe(eventReminderKey(event, reminder));
    // the Prague day, not UTC's: 00:30 in Prague is the day after
    expect(
      eventReminderKey(
        { ...event, startsAt: new Date('2026-11-28T23:30:00Z') },
        reminder,
      ),
    ).toBe('event-reminder:participant:event-1:alice:2026-11-29');
    expect(
      eventReminderKey(
        { ...event, startsAt: new Date('2026-12-05T17:00:00Z') },
        reminder,
      ),
    ).not.toBe(eventReminderKey(event, reminder));
    expect(
      eventReminderKey(event, { kind: 'organizer-24h', userId: 'alice' }),
    ).not.toBe(eventReminderKey(event, reminder));
  });
});

describe('Czech wording', () => {
  it.each([
    [1, '1 člověk'],
    [2, '2 lidé'],
    [4, '4 lidé'],
    [5, '5 lidí'],
    [12, '12 lidí'],
  ])('chybí %s → %s', (count, text) => {
    expect(peopleCount(count)).toBe(text);
  });

  it('names the day by the Prague calendar', () => {
    expect(relativeDay(start, before(23))).toBe('zítra');
    expect(relativeDay(start, before(47))).toBe('pozítří');
    expect(relativeDay(start, before(2))).toBe('dnes');
    // 23:30 Prague, an event at 01:00 the next night: tomorrow by the calendar
    expect(
      relativeDay(
        new Date('2026-11-29T00:00:00Z'),
        new Date('2026-11-28T22:30:00Z'),
      ),
    ).toBe('zítra');
  });

  it('the participant reminder says when, where and links the event', () => {
    const message = composeParticipantReminder(
      reminderEvent(),
      before(23),
      'https://hobbyhub.test',
    );
    expect(message.subject).toBe(
      'Zítra v 18:00: Večer u deskovek · Herna Karlín, Praha',
    );
    expect(message.email.details).toEqual([
      { label: 'Termín', value: 'so 28. 11. 2026 v 18:00 až 21:00' },
      { label: 'Místo', value: 'Herna Karlín, Praha' },
    ]);
    expect(message.email.action).toEqual({
      label: 'Zobrazit akci',
      url: 'https://hobbyhub.test/akce/event-1',
    });
    // nothing about the minimum, that is the organizer's (#552)
    expect(JSON.stringify(message)).not.toMatch(/minim/i);
  });

  it('the participant reminder invites a friend with the link the detail shares (#552)', () => {
    const { email } = composeParticipantReminder(
      reminderEvent(),
      before(23),
      'https://hobbyhub.test',
    );
    expect(email.links).toEqual([
      {
        label: 'Chceš na akci jít i s kamarádem? Pozvi ho.',
        url: 'https://hobbyhub.test/akce/event-1',
      },
    ]);
    expect(
      composeParticipantReminderInApp(
        { ...reminderEvent(), visibility: 'private' },
        before(23),
      ).text,
    ).toBe(
      'Zítra v 18:00: Večer u deskovek · Herna Karlín, Praha. Chceš na akci jít i s kamarádem? Pozvi ho.',
    );
  });

  it('a members-only event invites nobody (#552)', () => {
    const event = { ...reminderEvent(), visibility: 'members' as const };
    const message = composeParticipantReminder(
      event,
      before(23),
      'https://hobbyhub.test',
    );
    expect(message.email.links).toEqual([]);
    expect(JSON.stringify(message)).not.toMatch(/kamarád|Pozvi/);
    expect(composeParticipantReminderInApp(event, before(23)).text).toBe(
      'Zítra v 18:00: Večer u deskovek · Herna Karlín, Praha',
    );
  });

  it('„Zítra pořádáš“ says when, where, how full and links the event (#552)', () => {
    const event = { ...reminderEvent(), minParticipants: 2 };
    const message = composeOrganizerReminder(
      event,
      before(23),
      'https://hobbyhub.test',
    );
    expect(message.subject).toBe('Zítra pořádáš: Večer u deskovek');
    expect(message.email.heading).toBe('Zítra pořádáš: Večer u deskovek');
    expect(message.email.details).toEqual([
      { label: 'Termín', value: 'so 28. 11. 2026 v 18:00 až 21:00' },
      { label: 'Místo', value: 'Herna Karlín, Praha' },
      { label: 'Obsazenost', value: '2 z 8' },
    ]);
    expect(message.email.action).toEqual({
      label: 'Zobrazit akci',
      url: 'https://hobbyhub.test/akce/event-1',
    });
    expect(JSON.stringify(message)).not.toMatch(/chybí|kamarád/);
    expect(
      composeOrganizerReminder(
        { ...event, maxParticipants: null },
        before(23),
        'https://hobbyhub.test',
      ).email.details[2],
    ).toEqual({ label: 'Obsazenost', value: '2' });
  });

  it('„Zítra pořádáš“ in the centre leads to the event; „Dnes“ soon after midnight (#552)', () => {
    expect(composeOrganizerReminderInApp(reminderEvent(), before(23))).toEqual({
      type: 'organizer_reminder',
      targetType: 'event',
      targetId: 'event-1',
      text: 'Zítra pořádáš: Večer u deskovek · v 18:00 · Herna Karlín, Praha · obsazenost 2 z 8',
    });
    // at 21:00 Prague, reminded at 01:00 the same day: „Dnes“ by the Prague calendar
    expect(
      composeOrganizerReminderInApp(
        { ...reminderEvent(), startsAt: new Date('2026-11-29T20:00:00Z') },
        new Date('2026-11-29T00:00:00Z'),
      ).text,
    ).toMatch(/^Dnes pořádáš: /);
  });

  it('the reminder in the centre is the subject and leads to the event (PO-13)', () => {
    expect(
      composeParticipantReminderInApp(reminderEvent(), before(23)),
    ).toEqual({
      type: 'participant_reminder',
      targetType: 'event',
      targetId: 'event-1',
      text: 'Zítra v 18:00: Večer u deskovek · Herna Karlín, Praha. Chceš na akci jít i s kamarádem? Pozvi ho.',
    });
    // 00:30 the next night in Prague: „zítra“ by the Prague calendar
    expect(
      composeParticipantReminderInApp(
        { ...reminderEvent(), startsAt: new Date('2026-11-28T23:30:00Z') },
        new Date('2026-11-28T03:00:00Z'),
      ).text,
    ).toMatch(/^Zítra v 00:30: Večer u deskovek · Herna Karlín, Praha\. /);
  });

  it.each([
    [3, 'Do minima chybí 1 člověk'],
    [4, 'Do minima chybí 2 lidé'],
    [7, 'Do minima chybí 5 lidí'],
  ])('the overview with a minimum of %s: %s', (min, heading) => {
    const message = composeOrganizerOverview(
      { ...reminderEvent(), minParticipants: min },
      before(47),
      'https://hobbyhub.test',
      false,
    );
    expect(message.email.heading).toBe(heading);
    expect(message.subject).toBe(`${heading}: Večer u deskovek`);
    expect(message.email.paragraphs[0]).toContain('je pozítří');
  });

  it('the overview in the centre: what is missing, when, and the event (#552)', () => {
    expect(composeOrganizerOverviewInApp(reminderEvent(), before(23))).toEqual({
      type: 'organizer_reminder',
      targetType: 'event',
      targetId: 'event-1',
      text: 'Do minima chybí 2 lidé: Večer u deskovek · v 18:00 · Zítra',
    });
    expect(
      composeOrganizerOverviewInApp(
        { ...reminderEvent(), minParticipants: 3 },
        before(47),
      ).text,
    ).toBe('Do minima chybí 1 člověk: Večer u deskovek · v 18:00 · za 2 dny');
  });

  it('the overview offers sharing the event page and cancelling on the detail', () => {
    const { email } = composeOrganizerOverview(
      reminderEvent(),
      before(23),
      'https://hobbyhub.test',
      false,
    );
    expect(email.action).toEqual({
      label: 'Sdílet odkaz',
      url: 'https://hobbyhub.test/akce/event-1',
    });
    expect(email.links).toEqual([
      {
        label: 'Zrušit akci',
        // Zrušit is in the detail's action panel, not in „Správa akce“ (review #568)
        url: 'https://hobbyhub.test/akce/event-1',
      },
    ]);
    expect(email.details).toContainEqual({
      label: 'Obsazenost',
      value: '2 z minima 4',
    });
  });

  it('„Zítra pořádáš“ counts the people off the app (#556) in the occupancy', () => {
    // 2 approved + 2 off the app of a maximum of 8, as the detail says
    expect(occupancy({ ...reminderEvent(), offAppCount: 2 })).toBe('4 z 8');
    expect(
      occupancy({ ...reminderEvent(), offAppCount: 2, maxParticipants: null }),
    ).toBe('4');
  });

  it('the overview counts the people off the app (#556) and says how many they are', () => {
    const { email, subject } = composeOrganizerOverview(
      { ...reminderEvent(), minParticipants: 6, offAppCount: 1 },
      before(23),
      'https://hobbyhub.test',
      false,
    );
    expect(subject).toBe('Do minima chybí 3 lidé: Večer u deskovek');
    expect(email.details).toContainEqual({
      label: 'Obsazenost',
      value: '3 z minima 6 (1 mimo aplikaci)',
    });
  });

  it('with the paid plan on: sharing stays the one button, promoting and topping are links under it (#104, #69)', () => {
    const { email } = composeOrganizerOverview(
      reminderEvent(),
      before(23),
      'https://hobbyhub.test',
      true,
    );
    expect(email.action).toEqual({
      label: 'Sdílet odkaz',
      url: 'https://hobbyhub.test/akce/event-1',
    });
    expect(email.links).toEqual([
      {
        label: 'Propagovat akci',
        url: 'https://hobbyhub.test/akce/event-1?propagovat=1',
      },
      {
        label: 'Topovat akci',
        url: 'https://hobbyhub.test/akce/event-1?topovat=1',
      },
      { label: 'Zrušit akci', url: 'https://hobbyhub.test/akce/event-1' },
    ]);
    expect(email.paragraphs[1]).toContain('bydlí do 25 km');
  });

  it('a promotion running already: no promoting link, topping stays (#104)', () => {
    const { email } = composeOrganizerOverview(
      {
        ...reminderEvent(),
        promotions: [
          {
            startsAt: before(30),
            endsAt: new Date(start.getTime() - HOUR),
            refundedAt: null,
          },
        ],
      },
      before(23),
      'https://hobbyhub.test',
      true,
    );
    expect(email.action.label).toBe('Sdílet odkaz');
    expect(email.links?.map((link) => link.label)).toEqual([
      'Topovat akci',
      'Zrušit akci',
    ]);
  });

  it('topped already but not promoted: promoting is offered, topping not', () => {
    const { email } = composeOrganizerOverview(
      { ...reminderEvent(), promotedUntil: new Date(start.getTime() - HOUR) },
      before(23),
      'https://hobbyhub.test',
      true,
    );
    expect(email.action.label).toBe('Sdílet odkaz');
    expect(email.links?.map((link) => link.label)).toEqual([
      'Propagovat akci',
      'Zrušit akci',
    ]);
  });

  it('with the paid plan off: only sharing and cancelling, as before', () => {
    const { email } = composeOrganizerOverview(
      reminderEvent(),
      before(23),
      'https://hobbyhub.test',
      false,
    );
    expect(email.action.label).toBe('Sdílet odkaz');
    expect(email.links?.map((link) => link.label)).toEqual(['Zrušit akci']);
  });

  it.each([
    ['members-only', { visibility: 'members' as const }],
    ['link-only', { visibility: 'private' as const }],
  ])(
    'with the paid plan on offers neither for an event only some can see: %s',
    (_, change) => {
      const { email } = composeOrganizerOverview(
        { ...reminderEvent(), ...change },
        before(47),
        'https://hobbyhub.test',
        true,
      );
      expect(email.links).toEqual([
        {
          label: 'Zrušit akci',
          url: 'https://hobbyhub.test/akce/event-1',
        },
      ]);
    },
  );

  it('offers „Topovat akci“ again once the earlier topping has ended', () => {
    const { email } = composeOrganizerOverview(
      { ...reminderEvent(), promotedUntil: before(48) },
      before(47),
      'https://hobbyhub.test',
      true,
    );
    expect(email.links?.map((link) => link.label)).toEqual([
      'Propagovat akci',
      'Topovat akci',
      'Zrušit akci',
    ]);
  });
});

describe('the undecided requests in the organizer reminders (#465)', () => {
  const waiting = (pendingRequests: number): ReminderEvent => ({
    ...reminderEvent(),
    pendingRequests,
  });
  const requests = {
    label: 'Vyřídit žádosti',
    url: 'https://hobbyhub.test/akce/event-1#zadosti',
  };

  it.each([
    [1, 'čeká 1 žádost'],
    [2, 'čekají 2 žádosti'],
    [4, 'čekají 4 žádosti'],
    [5, 'čeká 5 žádostí'],
    [12, 'čeká 12 žádostí'],
  ])('%s: „%s“', (count, text) => {
    expect(waitingRequests(count)).toBe(text);
  });

  it('they decide no reminder: the same ones go with or without them', () => {
    for (const now of [before(47), before(23), before(30)]) {
      expect(sent(waiting(3), now)).toEqual(sent(reminderEvent(), now));
    }
  });

  it('„Zítra pořádáš“ counts them and links the requests first', () => {
    const event = { ...waiting(3), minParticipants: 2 };
    const { email } = composeOrganizerReminder(
      event,
      before(23),
      'https://hobbyhub.test',
    );
    expect(email.details).toContainEqual({
      label: 'Čekající žádosti',
      value: '3',
    });
    expect(email.paragraphs).toContain(PENDING_REQUESTS_PARAGRAPH);
    expect(email.links).toEqual([
      requests,
      {
        label: 'Správa akce',
        url: 'https://hobbyhub.test/akce/event-1#sprava',
      },
    ]);
    expect(composeOrganizerReminderInApp(event, before(23)).text).toBe(
      'Zítra pořádáš: Večer u deskovek · v 18:00 · Herna Karlín, Praha · obsazenost 2 z 8 · čekají 3 žádosti',
    );
  });

  it('the overview below the minimum counts them too, 48 and 24 hours before', () => {
    for (const now of [before(47), before(23)]) {
      const { email } = composeOrganizerOverview(
        waiting(1),
        now,
        'https://hobbyhub.test',
        false,
      );
      expect(email.details).toContainEqual({
        label: 'Čekající žádosti',
        value: '1',
      });
      // right after what is missing: approving them may make it up
      expect(email.paragraphs[1]).toBe(PENDING_REQUESTS_PARAGRAPH);
      expect(email.links).toEqual([
        requests,
        { label: 'Zrušit akci', url: 'https://hobbyhub.test/akce/event-1' },
      ]);
    }
    expect(composeOrganizerOverviewInApp(waiting(5), before(47)).text).toBe(
      'Do minima chybí 2 lidé: Večer u deskovek · v 18:00 · za 2 dny · čeká 5 žádostí',
    );
  });

  it('without them nothing about requests', () => {
    const event = reminderEvent();
    const texts = JSON.stringify([
      composeOrganizerReminder(event, before(23), 'https://hobbyhub.test'),
      composeOrganizerOverview(
        event,
        before(23),
        'https://hobbyhub.test',
        false,
      ),
      composeOrganizerReminderInApp(event, before(23)),
      composeOrganizerOverviewInApp(event, before(23)),
    ]);
    expect(texts).not.toMatch(/žádost|#zadosti/);
  });
});
