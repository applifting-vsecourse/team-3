import { isWithinRatingWindow } from '@/modules/rating/domain/rating-window';
import {
  communityEvents,
  communityGroups,
} from '@/scripts/seed/data/community-data';
import { czechTowns } from '@/scripts/seed/data/czech-towns';
import {
  demoActivities,
  demoEvents,
  demoGroups,
  demoLocalities,
} from '@/scripts/seed/data/demo-data';
import { groupEvents } from '@/scripts/seed/data/group-events-data';
import { generatedPastEvents } from '@/scripts/seed/data/past-data';
import {
  presentationEvents,
  presentationNotifications,
  presentationPastEvents,
} from '@/scripts/seed/data/presentation-data';
import { pastEvents } from '@/scripts/seed/data/rating-data';
import {
  showcaseEvents,
  showcaseFriendships,
  showcaseGroups,
  showcaseNotifications,
  showcasePastEvents,
} from '@/scripts/seed/data/showcase-data';
import type { FriendshipRow } from './close-people';
import {
  buildContentRows,
  ContentRows,
  legacySeedContentWhere,
  seedAccounts,
} from './content-rows';

// Odkazy z dat na id: neznámý klíč nebo slug spadne tady, ne při seedu na stagingu.
const resolver =
  (keys: string[], prefix: string) =>
  (key: string): string => {
    if (!keys.includes(key)) throw new Error(`Unknown ${prefix} ${key}`);
    return `${prefix}-${key}`;
  };

const now = new Date('2026-11-02T12:00:00+01:00');

const build = (takenFriendships: FriendshipRow[] = []): ContentRows => {
  let next = 0;
  return buildContentRows({
    now,
    userId: resolver(
      seedAccounts.map((a) => a.key),
      'u',
    ),
    activityId: resolver(
      demoActivities.map((a) => a.slug),
      'a',
    ),
    localityId: resolver(
      [...demoLocalities, ...czechTowns].map((l) => l.slug),
      'l',
    ),
    newId: () => `id-${next++}`,
    takenFriendships,
  });
};

describe('buildContentRows', () => {
  it('turns all of the test data into rows, every reference resolved', () => {
    const rows = build();

    expect(rows.groups).toHaveLength(
      demoGroups.length + communityGroups.length + showcaseGroups.length,
    );
    expect(rows.events).toHaveLength(
      demoEvents.length +
        communityEvents.length +
        groupEvents.length +
        pastEvents.length +
        generatedPastEvents.length +
        showcaseEvents.length +
        showcasePastEvents.length +
        presentationEvents.length +
        presentationPastEvents.length,
    );
    expect(rows.friendships).toHaveLength(showcaseFriendships.length);
    expect(rows.notifications).toHaveLength(
      showcaseNotifications.length + presentationNotifications.length,
    );
    const ids = [
      ...rows.groups,
      ...rows.events,
      ...rows.friendships,
      ...rows.notifications,
    ].map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('writes the notifications as the app does, pointing at rows of the same build (#460)', () => {
    const rows = build();
    const targets = new Set([
      ...rows.events.map((e) => e.id),
      ...rows.groups.map((g) => g.id),
      ...seedAccounts.map((a) => `u-${a.key}`),
    ]);
    const texts = rows.notifications.map((n) => n.text);

    for (const notification of rows.notifications) {
      expect(targets.has(notification.targetId)).toBe(true);
      expect(new Date(notification.createdAt!).getTime()).toBeLessThan(
        now.getTime(),
      );
    }
    expect(texts).toContain('Lucie Svobodová ti posílá žádost o přátelství.');
    expect(texts).toContain(
      'Tvoje žádost o účast na akci „Deskovkový večer v Liberálu“ byla schválena.',
    );
    expect(texts).toContain(
      'Nové oznámení ve skupině „Florbal Podvinný mlýn“: Změna šatny',
    );
    // Jakub doesn't know David's full name yet: no friend, no application
    expect(texts).toContain('David P. ti posílá žádost o přátelství.');
    expect(rows.notifications.some((n) => n.readAt)).toBe(true);
    expect(rows.notifications.some((n) => !n.readAt)).toBe(true);
  });

  describe('with a friendship a tester left between Jakub and Petra', () => {
    const jakub = 'u-uzivatel';
    const petra = 'u-organizator';
    const pairKey = [jakub, petra].sort().join(':');
    const left = (
      requesterId: string,
      status: FriendshipRow['status'],
    ): ContentRows =>
      build([
        {
          requesterId,
          addresseeId: requesterId === jakub ? petra : jakub,
          pairKey,
          status,
        },
      ]);
    const between = (
      rows: ContentRows,
      type: string,
      userId: string,
      personId: string,
    ): string[] =>
      rows.notifications
        .filter(
          (n) =>
            n.type === type && n.userId === userId && n.targetId === personId,
        )
        .map((n) => n.text);

    it('says nothing of an acceptance while the request still waits', () => {
      const rows = left(jakub, 'pending');

      expect(between(build(), 'friend_accepted', jakub, petra)).toHaveLength(1);
      expect(rows.friendships.map((f) => f.pairKey)).not.toContain(pairKey);
      expect(between(rows, 'friend_accepted', jakub, petra)).toEqual([]);
      const jakubs = rows.notifications.filter((n) => n.userId === jakub);
      expect(jakubs.some((n) => n.text.includes('Petra Nováková'))).toBe(false);
    });

    it('leaves out a request the other one sent', () => {
      const rows = left(petra, 'pending');

      expect(between(build(), 'friend_request', petra, jakub)).toHaveLength(1);
      expect(between(rows, 'friend_request', petra, jakub)).toEqual([]);
      expect(between(rows, 'friend_accepted', jakub, petra)).toEqual([]);
    });

    it('keeps the acceptance with the full name when they are friends again', () => {
      const [text] = between(
        left(jakub, 'accepted'),
        'friend_accepted',
        jakub,
        petra,
      );

      expect(text).toContain('Petra Nováková');
    });
  });

  it('keys each friendship by its pair, as the friendship module does (#460)', () => {
    const rows = build();

    for (const f of rows.friendships) {
      expect(f.pairKey).toBe([f.requesterId, f.addresseeId].sort().join(':'));
      expect(Boolean(f.acceptedAt)).toBe(f.status === 'accepted');
    }
  });

  it("puts the groups' announcements in their groups, dated before the seed (#194)", () => {
    const rows = build();
    const groupIds = new Set(rows.groups.map((group) => group.id));

    expect(rows.groupAnnouncements.length).toBeGreaterThan(0);
    for (const announcement of rows.groupAnnouncements) {
      expect(groupIds.has(announcement.groupId)).toBe(true);
      expect(new Date(announcement.createdAt!).getTime()).toBeLessThan(
        now.getTime(),
      );
    }
  });

  it('dates each rating after its event ended, within the time to rate it', () => {
    const rows = build();
    const events = new Map(
      rows.events.map((e) => [
        e.id,
        { startsAt: e.startsAt as Date, endsAt: e.endsAt as Date },
      ]),
    );

    for (const rating of [...rows.ratings, ...rows.participantRatings]) {
      const event = events.get(rating.eventId)!;
      const ratedAt = rating.createdAt as Date;
      expect(ratedAt.getTime()).toBeGreaterThan(event.endsAt.getTime());
      expect(ratedAt.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(isWithinRatingWindow(event, ratedAt)).toBe(true);
    }
  });

  it('creates each event before its participants were approved', () => {
    const rows = build();
    const createdAt = new Map(
      rows.events.map((e) => [e.id, new Date(e.createdAt!).getTime()]),
    );

    for (const { eventId, approvedAt } of rows.participations) {
      if (!approvedAt) continue;
      expect(createdAt.get(eventId)).toBeLessThan(
        new Date(approvedAt).getTime(),
      );
    }
  });

  it('links members and participations to rows of the same build', () => {
    const rows = build();
    const groupIds = new Set(rows.groups.map((g) => g.id));
    const eventIds = new Set(rows.events.map((e) => e.id));

    // akce skupin (#181) míří na skupinu ze stejného sestavení
    const groupEventRows = rows.events.filter((e) => e.groupId);
    expect(groupEventRows.length).toBeGreaterThan(0);
    groupEventRows.forEach((e) => expect(groupIds.has(e.groupId!)).toBe(true));
    rows.groupMembers.forEach((m) =>
      expect(groupIds.has(m.groupId)).toBe(true),
    );
    for (const item of [
      ...rows.participations,
      ...rows.ratings,
      ...rows.participantRatings,
    ]) {
      expect(eventIds.has(item.eventId)).toBe(true);
    }
  });

  // the database checks the same with a composite foreign key (#180)
  it('rates only participants approved on that event', () => {
    const rows = build();
    const approved = new Set(
      rows.participations
        .filter((p) => p.status === 'approved')
        .map((p) => `${p.eventId} ${p.userId}`),
    );

    for (const rating of rows.participantRatings) {
      expect(approved.has(`${rating.eventId} ${rating.participantId}`)).toBe(
        true,
      );
    }
    for (const rating of rows.ratings) {
      expect(approved.has(`${rating.eventId} ${rating.userId}`)).toBe(true);
    }
  });

  it('stamps the ratings deleted by the superadmin with the seed time', () => {
    const rows = build();
    const deleted = [...pastEvents, ...generatedPastEvents].flatMap((e) => [
      ...e.ratings.filter((r) => r.deleted),
      ...e.participantRatings.filter((r) => r.deleted),
    ]);

    expect(
      [...rows.ratings, ...rows.participantRatings].filter(
        (r) => r.deletedAt === now,
      ),
    ).toHaveLength(deleted.length);
  });

  it("keeps the organizer's comments on participants (PO 4. 11.)", () => {
    const rows = build();
    const comments = [
      ...pastEvents,
      ...generatedPastEvents,
      ...showcasePastEvents,
    ].flatMap((e) =>
      e.participantRatings.flatMap((r) =>
        r.comment
          ? [{ participantId: `u-${r.userKey}`, comment: r.comment }]
          : [],
      ),
    );

    expect(comments.length).toBeGreaterThan(0);
    expect(
      rows.participantRatings.flatMap((r) =>
        r.comment
          ? [{ participantId: r.participantId, comment: r.comment }]
          : [],
      ),
    ).toEqual(comments);
  });
});

describe('legacySeedContentWhere', () => {
  const where = legacySeedContentWhere(
    {
      userId: (key) => `u-${key}`,
      localityId: (slug) => `l-${slug}`,
    },
    ['u-a'],
  );

  it('matches every event of the data by its organizer and title', () => {
    const events = where.events.OR as {
      organizerUserId: string;
      title: string;
    }[];

    expect(events).toHaveLength(
      demoEvents.length + communityEvents.length + pastEvents.length,
    );
    expect(events).toContainEqual({
      organizerUserId: `u-${demoEvents[0].organizerKey}`,
      title: demoEvents[0].title,
    });
    // a tester's event under a demo account has a title of its own
    expect(events.some((e) => e.title.startsWith('TEST'))).toBe(false);
  });

  it('matches the groups by their name before #181, administered by a seed account', () => {
    const groups = where.groups.OR as { name: string; localityId: string }[];

    expect(groups).toHaveLength(demoGroups.length + communityGroups.length);
    // the community group renamed in #181 still had the duplicate name
    expect(
      groups.filter(
        (g) => g.name === 'Běžci ze Stromovky' && g.localityId === 'l-praha-7',
      ),
    ).toHaveLength(2);
    expect(where.groups.members).toEqual({
      some: { userId: { in: ['u-a'] }, role: 'admin' },
    });
  });
});
