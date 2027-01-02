import { communityEvents } from './community-data';
import { demoEvents, demoGroups, demoUsers } from './demo-data';
import { toEventRow, type EventSource } from './demo-rows';
import { busyDays, groupEvents, SEED_MOMENTS } from './group-events-data';
import { generatedPastEvents } from './past-data';
import {
  FREE_ACCOUNT,
  FULL_EVENT,
  MISSING_SOON_EVENT,
  PLUS_ACCOUNT,
  presentationEvents,
  presentationNotifications,
  presentationPastEvents,
  presentationReports,
  presentationSavedEvents,
  presentationWaitlist,
  PROMOTED_EVENT,
  type SeedReport,
} from './presentation-data';
import {
  pastEvents,
  toPastEventRow,
  type PastEventSource,
} from './rating-data';
import { showcaseEvents, showcasePastEvents } from './showcase-data';

const HOUR_MS = 60 * 60 * 1000;
const upcoming = [
  ...demoEvents,
  ...communityEvents,
  ...groupEvents,
  ...showcaseEvents,
];
const past: PastEventSource[] = [
  ...pastEvents,
  ...generatedPastEvents,
  ...showcasePastEvents,
];
const eventOf = (key: string): EventSource =>
  presentationEvents.find((e) => e.key === key)!;
const approvedOf = (key: string): string[] =>
  eventOf(key)
    .participations.filter((p) => p.status === 'approved')
    .map((p) => p.userKey);
const verified = new Set(
  demoUsers.filter((u) => u.emailVerified).map((u) => u.key),
);

/** Whose the reported thing is: they can't report it in the app. */
const ownerOf = (target: SeedReport['target']): string[] => {
  switch (target.type) {
    case 'event':
      return [demoEvents.find((e) => e.key === target.key)!.organizerKey];
    case 'group':
      return demoGroups
        .find((g) => g.key === target.key)!
        .members.filter((m) => m.role === 'admin')
        .map((m) => m.userKey);
    case 'user':
      return [target.key];
    case 'rating':
      return [target.userKey];
  }
};

describe('data for the final presentation', () => {
  it('has a full open event people wait for, the demo account first, more than a day ahead', () => {
    const event = eventOf(FULL_EVENT);
    const [{ eventKey, userKeys }] = presentationWaitlist;

    expect(eventKey).toBe(FULL_EVENT);
    expect(event.approvalMode).toBe('open');
    expect(approvedOf(FULL_EVENT)).toHaveLength(event.maxParticipants);
    expect(userKeys.length).toBeGreaterThanOrEqual(2);
    expect(userKeys[0]).toBe('uzivatel');
    for (const key of userKeys) {
      expect(approvedOf(FULL_EVENT)).not.toContain(key);
      expect(key).not.toBe(event.organizerKey);
    }
    for (const now of SEED_MOMENTS) {
      expect(toEventRow(event, now).startsAt.getTime()).toBeGreaterThan(
        now.getTime() + 24 * HOUR_MS,
      );
    }
  });

  it('promotes an event Jakub sees at home: of his interests, with a place, and he is not going', () => {
    const event = demoEvents.find((e) => e.key === PROMOTED_EVENT)!;
    const jakub = demoUsers.find((u) => u.key === 'uzivatel')!;

    expect(event.organizerKey).toBe(PLUS_ACCOUNT);
    expect(jakub.interestSlugs).toContain(event.activitySlug);
    expect(event.participations.map((p) => p.userKey)).not.toContain(jakub.key);
    expect(event.participations.length).toBeLessThan(event.maxParticipants);
  });

  it('has an event of the account on Free that misses people a few days before it starts', () => {
    const event = eventOf(MISSING_SOON_EVENT);

    expect(event.organizerKey).toBe(FREE_ACCOUNT);
    expect(approvedOf(MISSING_SOON_EVENT).length).toBeLessThan(
      event.minParticipants,
    );
    for (const now of SEED_MOMENTS) {
      const ahead = toEventRow(event, now).startsAt.getTime() - now.getTime();
      expect(ahead).toBeGreaterThan(0);
      expect(ahead).toBeLessThan(4 * 24 * HOUR_MS);
    }
  });

  it('gives nobody two events in one day, those who wait included', () => {
    const others = busyDays(upcoming);
    for (const event of presentationEvents) {
      const waiting = presentationWaitlist
        .filter((w) => w.eventKey === event.key)
        .flatMap((w) => w.userKeys);
      const mine = busyDays([
        {
          ...event,
          participations: [
            ...event.participations,
            ...waiting.map((userKey) => ({
              userKey,
              status: 'approved' as const,
            })),
          ],
        },
      ]);
      for (const [userKey, days] of mine) {
        const clashes = [...days].filter((d) => others.get(userKey)?.has(d));
        expect([event.key, userKey, clashes]).toEqual([event.key, userKey, []]);
      }
    }
    const days = [...past, ...presentationPastEvents].flatMap((e) =>
      [e.organizerKey, ...e.participantKeys].map((k) => `${k} ${e.daysAgo}`),
    );
    const mineDays = presentationPastEvents.flatMap((e) =>
      [e.organizerKey, ...e.participantKeys].map((k) => `${k} ${e.daysAgo}`),
    );
    for (const day of mineDays) {
      expect([day, days.filter((d) => d === day).length]).toEqual([day, 1]);
    }
  });

  it('has past events that reached the minimum, one that did not, and cancelled ones with different reasons', () => {
    const now = new Date('2027-01-03T12:00:00+01:00');
    for (const event of presentationPastEvents) {
      expect(toPastEventRow(event, now).endsAt.getTime()).toBeLessThan(
        now.getTime(),
      );
      expect(event.participantKeys.length).toBeGreaterThan(0);
      for (const key of event.participantKeys) {
        expect(verified.has(key)).toBe(true);
        expect(key).not.toBe(event.organizerKey);
      }
      expect(event.participantKeys.length).toBeLessThanOrEqual(
        event.maxParticipants,
      );
    }
    const cancelled = presentationPastEvents.filter((e) => e.cancelReason);
    expect(new Set(cancelled.map((e) => e.cancelReason)).size).toBe(
      cancelled.length,
    );
    expect(cancelled.length).toBeGreaterThanOrEqual(5);

    const petras = [...past, ...presentationPastEvents].filter(
      (e) => e.organizerKey === PLUS_ACCOUNT && !e.cancelReason,
    );
    const reached = petras.filter(
      (e) => e.participantKeys.length >= e.minParticipants,
    );
    expect(petras.length).toBeGreaterThanOrEqual(8);
    expect(reached).toHaveLength(petras.length - 1);
  });

  it('saves an upcoming, a past and a cancelled event for Jakub, none he goes to', () => {
    const saved = presentationSavedEvents
      .filter((s) => s.userKey === 'uzivatel')
      .map((s) => s.eventKey);
    const up = [...upcoming, ...presentationEvents];
    const over = [...past, ...presentationPastEvents];

    expect(
      up.some((e) => saved.includes(e.key) && e.status === 'published'),
    ).toBe(true);
    expect(
      up.some((e) => saved.includes(e.key) && e.status === 'cancelled'),
    ).toBe(true);
    expect(over.some((e) => saved.includes(e.key))).toBe(true);
    for (const key of saved) {
      const goes =
        up
          .find((e) => e.key === key)
          ?.participations.some((p) => p.userKey === 'uzivatel') ??
        over.find((e) => e.key === key)!.participantKeys.includes('uzivatel');
      expect([key, goes]).toEqual([key, false]);
    }
  });

  it('has waiting and closed reports, nobody reporting what is their own', () => {
    expect(presentationReports.some((r) => !r.closed)).toBe(true);
    for (const outcome of ['dismissed', 'rating_deleted']) {
      expect(
        presentationReports.some((r) => r.closed?.outcome === outcome),
      ).toBe(true);
    }
    for (const { target, reporters, closed } of presentationReports) {
      for (const { userKey, hoursAgo } of reporters) {
        expect(verified.has(userKey)).toBe(true);
        if (closed) expect(closed.hoursAgo).toBeLessThan(hoursAgo);
        const own = ownerOf(target).includes(userKey);
        expect([target, own]).toEqual([target, false]);
      }
    }
    const [deleted] = presentationReports.filter(
      (r) => r.closed?.outcome === 'rating_deleted',
    );
    const target = deleted.target as { eventKey: string; userKey: string };
    expect(
      pastEvents
        .find((e) => e.key === target.eventKey)!
        .ratings.find((r) => r.userKey === target.userKey)?.deleted,
    ).toBe(true);
  });

  it('notifies Petra more than 50 times, of several kinds and days, the same kind in a row', () => {
    const mine = presentationNotifications
      .filter((n) => n.userKey === PLUS_ACCOUNT)
      .sort((a, b) => a.hoursAgo - b.hoursAgo);

    expect(mine.length).toBeGreaterThan(50);
    expect(
      mine.some((n) => 'personKey' in n && n.personKey === PLUS_ACCOUNT),
    ).toBe(false);
    expect(mine.every((n) => n.hoursAgo > 0)).toBe(true);
    expect(mine.some((n) => n.read)).toBe(true);
    expect(mine.some((n) => !n.read)).toBe(true);
    expect(new Set(mine.map((n) => n.type)).size).toBeGreaterThanOrEqual(4);
    expect(
      new Set(mine.map((n) => Math.floor(n.hoursAgo / 24))).size,
    ).toBeGreaterThan(10);
    const sameInARow = mine.filter(
      (n, i) =>
        i >= 2 &&
        [mine[i - 1], mine[i - 2]].every(
          (o) =>
            o.type === n.type &&
            'eventKey' in o &&
            'eventKey' in n &&
            o.eventKey === n.eventKey,
        ),
    );
    expect(sameInARow.length).toBeGreaterThan(0);
  });
});
