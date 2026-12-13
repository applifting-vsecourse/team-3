import { Prisma } from '@/generated/prisma/client';
import { friendshipPairKey } from '@/modules/friendship/domain/friendship';
import {
  composeAnnouncementInApp,
  composeEventInApp,
  composeFriendInApp,
  composeGroupRequestInApp,
  InAppMessage,
} from '@/modules/notification/domain/in-app';
import type { NotifiedEvent } from '@/modules/notification/domain/notification';
import {
  communityEvents,
  communityGroups,
  communityUsers,
} from '@/scripts/seed/data/community-data';
import {
  demoEvents,
  demoGroups,
  demoUsers,
} from '@/scripts/seed/data/demo-data';
import { toEventRow, toGroupRow } from '@/scripts/seed/data/demo-rows';
import { groupAnnouncements } from '@/scripts/seed/data/group-announcements-data';
import { groupEvents } from '@/scripts/seed/data/group-events-data';
import { generatedPastEvents } from '@/scripts/seed/data/past-data';
import { pastEvents, toPastEventRow } from '@/scripts/seed/data/rating-data';
import {
  SeedNotification,
  showcaseEvents,
  showcaseFriendships,
  showcaseGroups,
  showcaseNotifications,
  showcasePastEvents,
  showcaseUsers,
} from '@/scripts/seed/data/showcase-data';

/** Účty seedu: demo #47, komunita #150 a lidé mimo Prahu #460. Superadmin mezi nimi není. */
export const seedAccounts = [...demoUsers, ...communityUsers, ...showcaseUsers];

/** Převod klíčů a slugů z dat na id v databázi; `newId` dává id nových řádků. */
export type ContentRefs = {
  now: Date;
  userId: (key: string) => string;
  activityId: (slug: string) => string;
  localityId: (slug: string) => string;
  newId: () => string;
};

export type ContentRows = {
  groups: Prisma.GroupCreateManyInput[];
  groupMembers: Prisma.GroupMemberCreateManyInput[];
  groupAnnouncements: Prisma.GroupAnnouncementCreateManyInput[];
  events: Prisma.EventCreateManyInput[];
  participations: Prisma.ParticipationCreateManyInput[];
  ratings: Prisma.RatingCreateManyInput[];
  participantRatings: Prisma.ParticipantRatingCreateManyInput[];
  friendships: Prisma.FriendshipCreateManyInput[];
  notifications: Prisma.NotificationCreateManyInput[];
};

/**
 * Celý obsah seedu (demo #47, komunita #150 s krajskými městy #181, akce skupin,
 * oznámení skupin #194, proběhlé akce a hodnocení #180 a #181) jako řádky po tabulkách. Id si seed vygeneruje sám, takže vazby (člen → skupina,
 * účast → akce) jsou hotové předem a každá tabulka jde vložit jedním `createMany`.
 * Čistá funkce bez Prismy, aby šla otestovat.
 */
export function buildContentRows(refs: ContentRefs): ContentRows {
  const { now, userId, activityId, localityId, newId } = refs;
  const rows: ContentRows = {
    groups: [],
    groupMembers: [],
    groupAnnouncements: [],
    events: [],
    participations: [],
    ratings: [],
    participantRatings: [],
    friendships: [],
    notifications: [],
  };

  const groupIds = new Map<string, string>();
  const groupId = (key: string | null | undefined): string | null => {
    if (!key) return null;
    const id = groupIds.get(key);
    if (!id) throw new Error(`Unknown group ${key}`);
    return id;
  };

  // #460: what the notifications point at, by the data's keys
  const events = new Map<string, { id: string; title: string }>();
  const groups = new Map<string, { id: string; name: string }>();

  for (const group of [
    ...demoGroups,
    ...communityGroups,
    ...showcaseGroups,
  ].map((g) => toGroupRow(g, now))) {
    const groupId = newId();
    groupIds.set(group.key, groupId);
    groups.set(group.key, { id: groupId, name: group.name });
    rows.groups.push({
      id: groupId,
      name: group.name,
      description: group.description,
      activityId: activityId(group.activitySlug),
      localityId: localityId(group.localitySlug),
      type: group.type,
      status: group.status,
      deactivatedAt: group.deactivatedAt,
    });
    rows.groupMembers.push(
      ...group.members.map((member) => ({
        groupId,
        userId: userId(member.userKey),
        role: member.role,
        status: member.status,
        message: member.message,
      })),
    );
  }

  // #194: deleted with their group when the seed data is replaced
  for (const announcement of groupAnnouncements) {
    rows.groupAnnouncements.push({
      groupId: groupId(announcement.groupKey)!,
      senderId: userId(announcement.senderKey),
      subject: announcement.subject,
      body: announcement.body,
      createdAt: new Date(
        now.getTime() - announcement.daysAgo * 24 * 60 * 60 * 1000,
      ),
    });
  }

  for (const event of [
    ...demoEvents,
    ...communityEvents,
    ...groupEvents,
    ...showcaseEvents,
  ].map((e) => toEventRow(e, now))) {
    const eventId = newId();
    events.set(event.key, { id: eventId, title: event.title });
    rows.events.push({
      id: eventId,
      title: event.title,
      description: event.description,
      activityId: activityId(event.activitySlug),
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      lat: event.lat,
      lng: event.lng,
      address: event.address,
      localityId: localityId(event.localitySlug),
      minParticipants: event.minParticipants,
      maxParticipants: event.maxParticipants,
      priceCzk: event.price,
      level: event.level,
      whatToBring: event.equipment,
      approvalMode: event.approvalMode,
      visibility: event.visibility,
      organizerUserId: userId(event.organizerKey),
      groupId: groupId(event.groupKey),
      status: event.status,
      cancelReason: event.cancelReason,
      cancelledAt: event.cancelledAt,
    });
    rows.participations.push(
      ...event.participations.map((participation) => ({
        eventId,
        userId: userId(participation.userKey),
        status: participation.status,
        message: participation.message,
        approvedAt: participation.approvedAt,
      })),
    );
  }

  for (const event of [
    ...pastEvents,
    ...generatedPastEvents,
    ...showcasePastEvents,
  ].map((e) => toPastEventRow(e, now))) {
    const eventId = newId();
    events.set(event.key, { id: eventId, title: event.title });
    rows.events.push({
      id: eventId,
      title: event.title,
      description: event.description,
      activityId: activityId(event.activitySlug),
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      lat: event.lat,
      lng: event.lng,
      address: event.address,
      localityId: localityId(event.localitySlug),
      minParticipants: event.minParticipants,
      maxParticipants: event.maxParticipants,
      approvalMode: 'open',
      visibility: event.visibility ?? 'public',
      organizerUserId: userId(event.organizerKey),
      groupId: groupId(event.groupKey),
      ...(event.cancelReason
        ? {
            status: 'cancelled' as const,
            cancelReason: event.cancelReason,
            // zrušeno den před začátkem
            cancelledAt: new Date(
              event.startsAt.getTime() - 24 * 60 * 60 * 1000,
            ),
          }
        : { status: 'published' as const }),
    });
    rows.participations.push(
      ...event.participations.map((participation) => ({
        eventId,
        userId: userId(participation.userKey),
        status: 'approved' as const,
        approvedAt: participation.approvedAt,
      })),
    );
    rows.ratings.push(
      ...event.ratings.map((rating) => ({
        eventId,
        userId: userId(rating.userKey),
        eventStars: rating.eventStars,
        organizerStars: rating.organizerStars,
        comment: rating.comment,
        deletedAt: rating.deleted ? now : null,
      })),
    );
    rows.participantRatings.push(
      ...event.participantRatings.map((rating) => ({
        eventId,
        participantId: userId(rating.userKey),
        stars: rating.stars,
        comment: rating.comment,
        deletedAt: rating.deleted ? now : null,
      })),
    );
  }

  // #460: friends of the demo accounts and their notifications
  for (const friendship of showcaseFriendships) {
    const requesterId = userId(friendship.requesterKey);
    const addresseeId = userId(friendship.addresseeKey);
    const createdAt = hoursBefore(now, friendship.daysAgo * 24);
    rows.friendships.push({
      id: newId(),
      requesterId,
      addresseeId,
      pairKey: friendshipPairKey(requesterId, addresseeId),
      status: friendship.status,
      // accepted an hour after the request
      acceptedAt:
        friendship.status === 'accepted'
          ? new Date(createdAt.getTime() + HOUR_IN_MS)
          : null,
      createdAt,
      updatedAt: createdAt,
    });
  }

  const known = <T>(map: Map<string, T>, key: string, label: string): T => {
    const found = map.get(key);
    if (!found) throw new Error(`Unknown ${label} ${key}`);
    return found;
  };
  const person = (key: string): { id: string; name: string } => ({
    id: userId(key),
    name: known(accountNames, key, 'seed account'),
  });
  for (const notification of showcaseNotifications) {
    const message = notificationMessage(notification, {
      event: (key) => known(events, key, 'event'),
      group: (key) => known(groups, key, 'group'),
      person,
    });
    const createdAt = hoursBefore(now, notification.hoursAgo);
    rows.notifications.push({
      id: newId(),
      userId: userId(notification.userKey),
      ...message,
      createdAt,
      // read within the hour it came
      readAt: notification.read
        ? new Date(createdAt.getTime() + HOUR_IN_MS / 2)
        : null,
    });
  }

  return rows;
}

const HOUR_IN_MS = 60 * 60 * 1000;
const hoursBefore = (now: Date, hours: number): Date =>
  new Date(now.getTime() - hours * HOUR_IN_MS);

const accountNames = new Map(seedAccounts.map((a) => [a.key, a.name]));

/**
 * The upozornění as the app would have written it (#460): its text comes from
 * the same functions in `in-app.ts`, so it reads as one the app sent. They
 * read only the id and the title of an event, the rest is filled in to fit
 * the type.
 */
export function notificationMessage(
  notification: SeedNotification,
  refs: {
    event: (key: string) => { id: string; title: string };
    group: (key: string) => { id: string; name: string };
    person: (key: string) => { id: string; name: string };
  },
): InAppMessage {
  const eventOf = (key: string): NotifiedEvent => ({
    ...refs.event(key),
    startsAt: new Date(0),
    endsAt: null,
    address: '',
    cancelReason: null,
    approvedCount: 0,
    offAppCount: 0,
    maxParticipants: null,
    organizerId: '',
    emailOnJoin: false,
  });
  switch (notification.type) {
    case 'request_received':
      return composeEventInApp(
        {
          type: 'request-received',
          eventId: '',
          // the asker, so „Čeká na tebe“ can tell the request still waits (#596)
          applicantId: refs.person(notification.personKey).id,
          message: null,
        },
        eventOf(notification.eventKey),
        refs.person(notification.personKey),
      );
    case 'participant_joined':
    case 'participant_left':
      return composeEventInApp(
        {
          type:
            notification.type === 'participant_joined'
              ? 'participant-joined'
              : 'participant-left',
          eventId: '',
          participantId: '',
        },
        eventOf(notification.eventKey),
        refs.person(notification.personKey),
      );
    case 'request_approved':
    case 'request_rejected':
      return composeEventInApp(
        {
          type: 'request-decided',
          eventId: '',
          userIds: [],
          outcome:
            notification.type === 'request_approved' ? 'approved' : 'rejected',
        },
        eventOf(notification.eventKey),
        null,
      );
    case 'event_changed': {
      const when = { startsAt: new Date(0), endsAt: null };
      return composeEventInApp(
        {
          type: 'event-changed',
          eventId: '',
          change: {
            when:
              notification.change === 'when' ? { from: when, to: when } : null,
            place:
              notification.change === 'place' ? { from: '', to: '' } : null,
            price: null,
          },
        },
        eventOf(notification.eventKey),
        null,
      );
    }
    case 'group_announcement':
      return composeAnnouncementInApp({
        id: '',
        subject: notification.subject,
        body: '',
        senderId: '',
        group: refs.group(notification.groupKey),
      });
    case 'group_join_request':
      return composeGroupRequestInApp(
        {
          type: 'group-join-request',
          groupId: '',
          applicantId: refs.person(notification.personKey).id,
          message: null,
        },
        refs.group(notification.groupKey),
        refs.person(notification.personKey),
      );
    case 'friend_request':
    case 'friend_accepted':
      return composeFriendInApp(
        {
          type:
            notification.type === 'friend_request'
              ? 'friend-request'
              : 'friend-accepted',
          fromId: '',
          toId: '',
        },
        refs.person(notification.personKey),
      );
  }
}

/** Skupiny, které se v datech před #181 jmenovaly jinak (klíč → tehdejší název). */
const LEGACY_GROUP_NAMES: Record<string, string> = {
  // #167: druhá „Běžci ze Stromovky“ v Praze 7
  'kg-bezci-stromovka': 'Běžci ze Stromovky',
};

/**
 * Jak poznat obsah seedu v databázi z doby před #181, kdy seed id svých řádků
 * neukládal (`SeedState.eventIds`, `groupIds`). Akce: seedový organizátor
 * a název z dat. Skupina: název a lokalita z dat a seedový správce. Akce
 * a skupiny, které pod demo účty založili testeři (třeba „TEST…“ z QA), se
 * tím nechytí. Platí jen pro tento jeden přechod: další verze už mažou podle id.
 */
export function legacySeedContentWhere(
  refs: Pick<ContentRefs, 'userId' | 'localityId'>,
  accountIds: string[],
): { events: Prisma.EventWhereInput; groups: Prisma.GroupWhereInput } {
  const { userId, localityId } = refs;
  const events = [...demoEvents, ...communityEvents, ...pastEvents].map(
    (event) => ({
      organizerUserId: userId(event.organizerKey),
      title: event.title,
    }),
  );
  const groups = [...demoGroups, ...communityGroups].map((group) => ({
    name: LEGACY_GROUP_NAMES[group.key] ?? group.name,
    localityId: localityId(group.localitySlug),
  }));
  return {
    events: { OR: events },
    groups: {
      OR: groups,
      members: { some: { userId: { in: accountIds }, role: 'admin' } },
    },
  };
}
