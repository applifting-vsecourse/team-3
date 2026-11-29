import { communityEvents, communityUsers, isPrague } from './community-data';
import { czechTowns } from './czech-towns';
import { demoEvents, demoGroups, demoLocalities, demoUsers } from './demo-data';
import { toEventRow } from './demo-rows';
import { groupAnnouncements } from './group-announcements-data';
import { busyDays, groupEvents, SEED_MOMENTS } from './group-events-data';
import { toPastEventRow } from './rating-data';
import {
  PETRA_APPROVAL_EVENT,
  PETRA_MISSING_EVENT,
  showcaseEvents,
  showcaseFriendships,
  showcaseGroups,
  showcaseNotifications,
  showcasePastEvents,
  showcaseUsers,
} from './showcase-data';

// Kontroly dat pro Sprint Review 5 (#460), viz hlavička showcase-data.ts.

const accounts = [...demoUsers, ...communityUsers, ...showcaseUsers];
const accountKeys = new Set(accounts.map((a) => a.key));
const towns = new Map(
  [...demoLocalities, ...czechTowns].map((l) => [
    l.slug,
    l as { slug: string; lat: number; lng: number; parentSlug?: string | null },
  ]),
);
/** The town of a locality: a Prague district is in Prague. */
const townOf = (slug: string) => {
  const locality = towns.get(slug);
  return locality?.parentSlug ? towns.get(locality.parentSlug) : locality;
};
const allEvents = [...showcaseEvents, ...showcasePastEvents];
const groups = [...demoGroups, ...showcaseGroups];
const upcoming = (key: string) => showcaseEvents.find((e) => e.key === key)!;
const approvedCount = (event: (typeof showcaseEvents)[number]): number =>
  event.participations.filter((p) => p.status === 'approved').length;

describe('showcase data for Sprint Review 5 (#460)', () => {
  it('adds new verified people outside Prague, none clashing with other accounts', () => {
    expect(showcaseUsers.length).toBeGreaterThanOrEqual(10);
    for (const user of showcaseUsers) {
      expect(isPrague(user.homeLocalitySlug)).toBe(false);
      expect(towns.has(user.homeLocalitySlug)).toBe(true);
      expect(user.emailVerified).toBe(true);
      expect(user.interestSlugs.length).toBeGreaterThan(0);
    }
    for (const field of ['key', 'email', 'username'] as const) {
      const values = accounts.map((a) => a[field]);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it('gives everyone outside Prague someone from the same town with an interest in common (Najdi parťáka)', () => {
    for (const user of showcaseUsers) {
      const partner = showcaseUsers.find(
        (other) =>
          other.key !== user.key &&
          other.homeLocalitySlug === user.homeLocalitySlug &&
          other.interestSlugs.some((slug) => user.interestSlugs.includes(slug)),
      );
      expect(`${user.key} ${Boolean(partner)}`).toBe(`${user.key} true`);
    }
    const cities = new Set(showcaseUsers.map((u) => u.homeLocalitySlug));
    for (const city of ['brno', 'ostrava', 'plzen', 'olomouc', 'liberec']) {
      expect(cities.has(city)).toBe(true);
    }
  });

  it('places every event in a catalog locality, its point within 0.2° of its town', () => {
    for (const event of allEvents) {
      const town = townOf(event.localitySlug);
      expect(`${event.key} ${Boolean(town)}`).toBe(`${event.key} true`);
      expect(Math.abs(event.lat - town!.lat)).toBeLessThan(0.2);
      expect(Math.abs(event.lng - town!.lng)).toBeLessThan(0.2);
    }
    // most of them outside Prague
    expect(
      allEvents.filter((e) => !isPrague(e.localitySlug)).length,
    ).toBeGreaterThanOrEqual(15);
  });

  it('keeps upcoming events in the future and past ones over, whenever the seed runs', () => {
    for (const now of SEED_MOMENTS) {
      for (const event of showcaseEvents) {
        expect(toEventRow(event, now).startsAt.getTime()).toBeGreaterThan(
          now.getTime(),
        );
      }
      for (const event of showcasePastEvents) {
        expect(toPastEventRow(event, now).endsAt.getTime()).toBeLessThan(
          now.getTime(),
        );
      }
    }
  });

  it('gives Petra an upcoming approval event with a request waiting and one missing people', () => {
    const petras = showcaseEvents.filter(
      (e) => e.organizerKey === 'organizator',
    );
    expect(petras.length).toBeGreaterThanOrEqual(2);

    const approval = upcoming(PETRA_APPROVAL_EVENT);
    expect(approval.organizerKey).toBe('organizator');
    expect(approval.approvalMode).toBe('approval');
    expect(approval.participations.some((p) => p.status === 'pending')).toBe(
      true,
    );
    expect(approvedCount(approval)).toBeLessThan(approval.maxParticipants);

    const missing = upcoming(PETRA_MISSING_EVENT);
    expect(missing.organizerKey).toBe('organizator');
    expect(approvedCount(missing)).toBeLessThan(missing.minParticipants);
  });

  it('lets only seed accounts take part, never the organizer, within capacity', () => {
    for (const event of allEvents) {
      expect(accountKeys.has(event.organizerKey)).toBe(true);
      const keys =
        'participations' in event
          ? event.participations.map((p) => p.userKey)
          : event.participantKeys;
      expect(new Set(keys).size).toBe(keys.length);
      for (const key of keys) {
        expect(accountKeys.has(key)).toBe(true);
        expect(key).not.toBe(event.organizerKey);
      }
    }
    for (const event of showcaseEvents) {
      expect(approvedCount(event)).toBeLessThanOrEqual(event.maxParticipants);
    }
  });

  it("holds a group's events by its active admin, for its active members", () => {
    for (const event of allEvents.filter((e) => e.groupKey)) {
      const group = showcaseGroups.find((g) => g.key === event.groupKey)!;
      const active = group.members.filter((m) => m.status === 'active');
      expect(
        active.some(
          (m) => m.userKey === event.organizerKey && m.role === 'admin',
        ),
      ).toBe(true);
      const keys =
        'participations' in event
          ? event.participations.map((p) => p.userKey)
          : event.participantKeys;
      for (const key of keys) {
        expect(active.some((m) => m.userKey === key)).toBe(true);
      }
      expect(event.localitySlug).toBe(group.localitySlug);
      expect(event.activitySlug).toBe(group.activitySlug);
    }
  });

  it('gives nobody two events in one day, with the other seed events too', () => {
    const others = busyDays([
      ...demoEvents,
      ...communityEvents,
      ...groupEvents,
    ]);
    const mine = new Map<string, Set<string>>();
    for (const event of showcaseEvents) {
      for (const [userKey, days] of busyDays([event])) {
        for (const day of days) {
          const clash =
            others.get(userKey)?.has(day) || mine.get(userKey)?.has(day);
          expect(`${event.key} ${userKey} ${day} ${Boolean(clash)}`).toBe(
            `${event.key} ${userKey} ${day} false`,
          );
        }
        mine.set(userKey, new Set([...(mine.get(userKey) ?? []), ...days]));
      }
    }
    const pastDays = new Set<string>();
    for (const event of showcasePastEvents) {
      for (const key of [event.organizerKey, ...event.participantKeys]) {
        const day = `${key} ${event.daysAgo}`;
        expect(pastDays.has(day)).toBe(false);
        pastDays.add(day);
      }
    }
  });

  it('rates past events only by their participants, and not Petra nor Jakub (rating-data.ts)', () => {
    for (const event of showcasePastEvents) {
      expect(event.ratings.length).toBeGreaterThan(0);
      expect(event.participantRatings.length).toBeGreaterThan(0);
      for (const rating of [...event.ratings, ...event.participantRatings]) {
        expect(event.participantKeys).toContain(rating.userKey);
        expect(['organizator', 'uzivatel']).not.toContain(rating.userKey);
      }
      for (const rating of event.ratings) {
        for (const stars of [rating.eventStars, rating.organizerStars]) {
          expect(stars).toBeGreaterThanOrEqual(1);
          expect(stars).toBeLessThanOrEqual(5);
        }
      }
      expect(['organizator', 'uzivatel']).not.toContain(event.organizerKey);
    }
  });

  it('makes each pair friends at most once, between two different seed accounts', () => {
    const pairs = showcaseFriendships.map((f) =>
      [f.requesterKey, f.addresseeKey].sort().join(' '),
    );
    expect(new Set(pairs).size).toBe(pairs.length);
    for (const f of showcaseFriendships) {
      expect(f.requesterKey).not.toBe(f.addresseeKey);
      expect(accountKeys.has(f.requesterKey)).toBe(true);
      expect(accountKeys.has(f.addresseeKey)).toBe(true);
    }
    // demo accounts: friends with each other, a request waiting either way
    const of = (key: string) =>
      showcaseFriendships.filter(
        (f) => f.requesterKey === key || f.addresseeKey === key,
      );
    expect(of('uzivatel').filter((f) => f.status === 'accepted').length).toBe(
      4,
    );
    expect(
      of('uzivatel').some(
        (f) => f.status === 'pending' && f.addresseeKey === 'uzivatel',
      ),
    ).toBe(true);
    expect(
      of('uzivatel').some(
        (f) => f.status === 'pending' && f.requesterKey === 'uzivatel',
      ),
    ).toBe(true);
    expect(
      of('organizator').some(
        (f) => f.status === 'pending' && f.addresseeKey === 'organizator',
      ),
    ).toBe(true);
  });

  it('notifies only of what the data say happened', () => {
    const friendship = (from: string, to: string, status: string) =>
      showcaseFriendships.some(
        (f) =>
          f.requesterKey === from &&
          f.addresseeKey === to &&
          f.status === status,
      );
    const anyEvent = (key: string) =>
      showcaseEvents.find((e) => e.key === key)!;
    const statusOf = (eventKey: string, userKey: string) =>
      anyEvent(eventKey).participations.find((p) => p.userKey === userKey)
        ?.status;

    for (const n of showcaseNotifications) {
      const label = `${n.userKey} ${n.type}`;
      let ok: boolean;
      switch (n.type) {
        case 'friend_request':
          // a request still waiting, or one the user since accepted
          ok =
            friendship(n.personKey, n.userKey, 'pending') ||
            friendship(n.personKey, n.userKey, 'accepted');
          break;
        case 'friend_accepted':
          ok = friendship(n.userKey, n.personKey, 'accepted');
          break;
        case 'request_received':
          ok =
            anyEvent(n.eventKey).organizerKey === n.userKey &&
            anyEvent(n.eventKey).approvalMode === 'approval' &&
            statusOf(n.eventKey, n.personKey) === 'pending';
          break;
        case 'participant_joined':
          ok =
            anyEvent(n.eventKey).organizerKey === n.userKey &&
            statusOf(n.eventKey, n.personKey) === 'approved';
          break;
        case 'participant_left':
          ok =
            anyEvent(n.eventKey).organizerKey === n.userKey &&
            statusOf(n.eventKey, n.personKey) === 'withdrawn';
          break;
        case 'request_approved':
          ok =
            anyEvent(n.eventKey).approvalMode === 'approval' &&
            statusOf(n.eventKey, n.userKey) === 'approved';
          break;
        case 'request_rejected':
          ok = statusOf(n.eventKey, n.userKey) === 'rejected';
          break;
        case 'event_changed':
          ok = statusOf(n.eventKey, n.userKey) === 'approved';
          break;
        case 'group_announcement': {
          const group = groups.find((g) => g.key === n.groupKey)!;
          ok =
            groupAnnouncements.some(
              (a) => a.groupKey === n.groupKey && a.subject === n.subject,
            ) &&
            group.members.some(
              (m) => m.userKey === n.userKey && m.status === 'active',
            );
          break;
        }
        case 'group_join_request': {
          const group = groups.find((g) => g.key === n.groupKey)!;
          ok =
            group.members.some(
              (m) =>
                m.userKey === n.userKey &&
                m.role === 'admin' &&
                m.status === 'active',
            ) &&
            group.members.some(
              (m) => m.userKey === n.personKey && m.status === 'pending',
            );
          break;
        }
      }
      expect(`${label} ${ok}`).toBe(`${label} true`);
      expect(n.hoursAgo).toBeGreaterThan(0);
    }
  });

  it('gives Petra, Jakub and Tomáš unread and read notifications of several kinds', () => {
    for (const key of ['organizator', 'uzivatel', 'spravce']) {
      const mine = showcaseNotifications.filter((n) => n.userKey === key);
      expect(mine.some((n) => n.read)).toBe(true);
      expect(mine.some((n) => !n.read)).toBe(true);
    }
    expect(
      new Set(showcaseNotifications.map((n) => n.type)).size,
    ).toBeGreaterThanOrEqual(8);
  });
});
