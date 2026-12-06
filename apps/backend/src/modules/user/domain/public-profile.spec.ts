import { STRANGER } from './profile-visibility';
import {
  PAST_EVENTS_TAKE,
  publicProfile,
  visibleDetails,
  type AttendedEventRecord,
  type PersonalRatingRecord,
  type PublicEventRecord,
  type PublicUserRecord,
  type ReceivedRatingRecord,
} from './public-profile';

// #346: a viewer close to nobody: names by the nickname alone
const NOBODY: ReadonlySet<string> = new Set();

const now = new Date('2026-11-06T12:00:00Z');
const user: PublicUserRecord = {
  id: 'user',
  name: 'Jana Nová',
  nickname: 'Jana N.',
  interests: [{ activity: { id: 'run', name: 'Běh' } }],
  bio: 'Běhám po Stromovce.',
  photoImageKey: 'photo-key',
  photoVisibility: 'everyone',
  bioVisibility: 'everyone',
  pastEventsVisibility: 'friends',
};
const event = (
  changes: Partial<PublicEventRecord> = {},
): PublicEventRecord => ({
  id: 'public-event',
  title: 'Volejbal',
  status: 'published',
  visibility: 'public',
  groupId: null,
  organizerUserId: 'user',
  startsAt: new Date('2026-11-01T10:00:00Z'),
  endsAt: null,
  address: 'Hala Strahov, Vaníčkova 2, Praha 6',
  minParticipants: 1,
  offAppCount: 0,
  locality: { id: 'p6', slug: 'praha-6', name: 'Praha' },
  activity: {
    id: 'volejbal',
    slug: 'volejbal',
    name: 'Volejbal',
    category: { id: 'sport', slug: 'sport', name: 'Sport', icon: 'ball' },
  },
  _count: { participations: 3 },
  ...changes,
});
const received = (
  changes: Partial<ReceivedRatingRecord> = {},
): ReceivedRatingRecord => ({
  id: 'received',
  stars: 5,
  comment: 'Díky za hru.',
  createdAt: now,
  deletedAt: null,
  event: {
    ...event(),
    organizer: {
      id: 'host',
      name: 'Petr Dvořák',
      nickname: 'Petr',
      deletedAt: null,
      blockedAt: null,
    },
  },
  ...changes,
});
const personal = (
  changes: Partial<PersonalRatingRecord> = {},
): PersonalRatingRecord => ({
  organizerStars: 4,
  eventStars: 5,
  deletedAt: null,
  event: event(),
  ...changes,
});

describe('public profile privacy (#179)', () => {
  it('does not expose account/contact fields, home locality, attendance or groups from a broader adapter record', () => {
    const row = {
      ...user,
      email: 'private@example.com',
      homeLocality: { name: 'private-home' },
      accounts: [{ password: 'test-private-hash' }],
      participations: ['private-attendance'],
      groupMemberships: ['private-group'],
    };
    const result = publicProfile(row, [], [], [], now, NOBODY);
    expect(Object.keys(result).sort()).toEqual(
      [
        'id',
        // #346: the nickname, and the full name only for the close (here null)
        'nickname',
        'fullName',
        'interests',
        'participantSummary',
        'organizerSummary',
        'eventSummary',
        'participantRatings',
        'organizedEvents',
      ].sort(),
    );
    expect(JSON.stringify(result)).not.toMatch(
      /private@example|private-home|test-private-hash|private-attendance|private-group/,
    );
    expect(result.participantSummary).toEqual({ average: null, count: 0 });
  });
  it('lists only ratings from public events; the others count in the average alone', () => {
    const privateRating = received({ id: 'private-rating', stars: 4 });
    privateRating.event = {
      ...privateRating.event,
      id: 'private-event-id',
      title: 'private-event-title',
      visibility: 'private',
    };
    const membersRating = received({ id: 'members-rating', stars: 3 });
    membersRating.event = {
      ...membersRating.event,
      id: 'members-event-id',
      title: 'members-event-title',
      visibility: 'members',
    };
    const result = publicProfile(
      user,
      [received(), privateRating, membersRating],
      [],
      [],
      now,
      NOBODY,
    );
    expect(result.participantRatings.map((row) => row.event)).toEqual([
      { id: 'public-event', title: 'Volejbal' },
    ]);
    expect(result.participantSummary).toEqual({ average: 4, count: 3 });
    expect(JSON.stringify(result)).not.toMatch(/private-event-|members-event-/);
  });
  it('omits deleted ratings and ratings of hidden, cancelled or unfinished events', () => {
    const rows = [received(), received({ id: 'removed', deletedAt: now })];
    for (const status of ['hidden', 'deleted', 'cancelled'])
      rows.push(received({ event: { ...received().event, status } }));
    rows.push(
      received({
        event: {
          ...received().event,
          endsAt: new Date('2026-11-07T12:00:00Z'),
        },
      }),
    );
    const result = publicProfile(user, rows, [], [], now, NOBODY);
    expect(result.participantRatings).toHaveLength(1);
    expect(result.participantSummary).toEqual({ average: 5, count: 1 });
  });
  // #346
  it('names the person and the rating author by the nickname, the full name only to the close', () => {
    const stranger = publicProfile(user, [received()], [], [], now, NOBODY);
    expect(stranger).toMatchObject({ nickname: 'Jana N.', fullName: null });
    expect(stranger.participantRatings[0].author).toEqual({
      id: 'host',
      nickname: 'Petr',
      fullName: null,
    });
    expect(JSON.stringify(stranger)).not.toMatch(/Jana Nová|Petr Dvořák/);

    const friend = publicProfile(
      user,
      [received()],
      [],
      [],
      now,
      new Set(['user']),
    );
    expect(friend).toMatchObject({ fullName: 'Jana Nová' });
    expect(friend.participantRatings[0].author?.fullName).toBeNull();
  });
  it('does not identify a deleted or blocked author', () => {
    const row = received();
    row.event.organizer = {
      id: 'private-author-id',
      name: 'private-author-name',
      nickname: 'private-author-nickname',
      deletedAt: now,
      blockedAt: null,
    };
    const result = publicProfile(user, [row], [], [], now, NOBODY);
    expect(result.participantRatings[0].author).toBeNull();
    expect(JSON.stringify(result)).not.toMatch(/private-author/);
  });
  it.each([0, 3])(
    'exposes the approved total %s without participation records',
    (count) => {
      const row = {
        ...event({ _count: { participations: count } }),
        participations: [
          { userId: 'private-participant', user: { name: 'private-name' } },
        ],
      };
      const result = publicProfile(user, [], [], [row], now, NOBODY);
      expect(result.organizedEvents[0].approvedCount).toBe(count);
      expect(JSON.stringify(result.organizedEvents)).not.toMatch(
        /private-participant|private-name|participations|_count/,
      );
    },
  );
  it('says how many were missing to the minimum, so the card can say „Nekonalo se“ (review #323)', () => {
    const below = event({
      minParticipants: 4,
      _count: { participations: 1 },
    });
    const held = event({ id: 'held', _count: { participations: 5 } });
    const result = publicProfile(user, [], [], [below, held], now, NOBODY);
    expect(result.organizedEvents.map((e) => [e.id, e.missingToMin])).toEqual([
      ['public-event', 3],
      ['held', 0],
    ]);
  });
  it('lists only finished public personal events and their own nondeleted rating averages', () => {
    const privateEvent = event({ id: 'private-event', visibility: 'private' });
    const personalRows = [
      personal(),
      personal({ eventStars: 3, organizerStars: 2, event: privateEvent }),
      personal({ deletedAt: now }),
      personal({ event: event({ groupId: 'group' }) }),
    ];
    const events = [
      event(),
      privateEvent,
      event({ visibility: 'members' }),
      event({ groupId: 'group' }),
      event({ status: 'cancelled' }),
      event({ status: 'hidden' }),
      event({ organizerUserId: 'somebody-else' }),
      event({ endsAt: new Date('2026-11-07T12:00:00Z') }),
    ];
    const result = publicProfile(user, [], personalRows, events, now, NOBODY);
    expect(result.organizedEvents).toHaveLength(1);
    expect(result.organizedEvents[0].rating).toEqual({ average: 5, count: 1 });
    expect(result.organizerSummary).toEqual({ average: 3, count: 2 });
    expect(result.eventSummary).toEqual({ average: 4, count: 2 });
  });
  it('gives an organised event what the past event card shows (#179)', () => {
    const result = publicProfile(user, [], [], [event()], now, NOBODY);
    expect(result.organizedEvents[0]).toMatchObject({
      address: 'Hala Strahov, Vaníčkova 2, Praha 6',
      locality: { id: 'p6', slug: 'praha-6', name: 'Praha' },
      activity: { slug: 'volejbal', category: { icon: 'ball' } },
      localityName: 'Praha',
      activityName: 'Volejbal',
    });
  });
});

describe('photo, bio and visited events by who looks (B-014, #64)', () => {
  const attended = (
    id: string,
    changes: Partial<PublicEventRecord> = {},
  ): AttendedEventRecord => ({
    ...event({ id, organizerUserId: 'host', ...changes }),
    ratings: [{ eventStars: 4 }, { eventStars: 5 }],
  });
  const organizer = { ...STRANGER, isOrganizer: true };

  it('a stranger sees no field set to organizers; the organizer of their event does', () => {
    const person = {
      ...user,
      photoVisibility: 'organizers' as const,
      bioVisibility: 'organizers' as const,
      pastEventsVisibility: 'organizers' as const,
    };
    expect(visibleDetails(person, STRANGER, [attended('e1')], now)).toEqual({
      bio: null,
      photoKey: null,
      pastEvents: null,
    });
    expect(
      visibleDetails(person, organizer, [attended('e1')], now),
    ).toMatchObject({
      bio: 'Běhám po Stromovce.',
      photoKey: 'photo-key',
      pastEvents: [{ id: 'e1', rating: { average: 4.5, count: 2 } }],
    });
  });

  it('a friend sees what is set to friends, a stranger does not', () => {
    const person = {
      ...user,
      photoVisibility: 'friends' as const,
      bioVisibility: 'friends' as const,
    };
    const friend = { ...STRANGER, isFriend: true };
    expect(visibleDetails(person, friend, [], now)).toMatchObject({
      bio: 'Běhám po Stromovce.',
      photoKey: 'photo-key',
      pastEvents: [],
    });
    expect(visibleDetails(person, STRANGER, [], now)).toEqual({
      bio: null,
      photoKey: null,
      pastEvents: null,
    });
  });

  it('nobody: only the person', () => {
    const person = {
      ...user,
      photoVisibility: 'nobody' as const,
      bioVisibility: 'nobody' as const,
      pastEventsVisibility: 'nobody' as const,
    };
    expect(
      visibleDetails(person, { ...organizer, isFriend: true }, [], now),
    ).toEqual({ bio: null, photoKey: null, pastEvents: null });
    expect(
      visibleDetails(person, { ...STRANGER, isSelf: true }, [], now),
    ).toEqual({
      bio: 'Běhám po Stromovce.',
      photoKey: 'photo-key',
      pastEvents: [],
    });
  });

  it('never lists a private, unfinished or own event among the visited ones, and at most ten', () => {
    const person = { ...user, pastEventsVisibility: 'everyone' as const };
    const rows = [
      attended('private', { visibility: 'private' }),
      attended('members', { visibility: 'members' }),
      attended('future', { startsAt: new Date('2026-12-01T10:00:00Z') }),
      attended('own', { organizerUserId: user.id }),
      ...Array.from({ length: 12 }, (_, index) => attended(`e${index}`)),
    ];
    const result = visibleDetails(person, STRANGER, rows, now).pastEvents;
    expect(result?.map(({ id }) => id)).toEqual(
      Array.from({ length: PAST_EVENTS_TAKE }, (_, index) => `e${index}`),
    );
  });
});
