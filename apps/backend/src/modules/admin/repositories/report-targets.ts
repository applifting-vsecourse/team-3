import type { PrismaService } from '@/core/prisma/prisma.service';
import type { ReportTargetType } from '@/modules/report/domain/report';

/**
 * Someone the queue names (#67): a link to the profile, unless the account is blocked or
 * deleted and the profile is „nenalezeno“ (review #545).
 */
export type QueuePerson = { id: string; name: string; isGone: boolean };

/**
 * A reported rating as the superadmin needs it to decide (#67): the text itself, who wrote it and
 * about whom, at which event. The text is the current one: the author may still change it within
 * the rating window (B-060); what was reported is each report's `reported`.
 */
export type ReportedRating = {
  /** The participant's stars (participant_rating) or the event's stars (rating). */
  stars: number;
  /** rating: the stars for the organizer; null for a participant_rating. */
  organizerStars: number | null;
  comment: string | null;
  author: QueuePerson;
  /** participant_rating: the rated participant; else null. */
  participant: QueuePerson | null;
  /**
   * participant_rating at a public event (review #605): the participant's public profile shows
   * it, so the queue links there; otherwise only the event is a link. False for a `rating`.
   */
  isOnPublicProfile: boolean;
  event: { id: string; title: string };
};

/**
 * What became of the target: `blocked` user (no profile to open), `deactivated` event or group
 * (the superadmin still opens it and can put it back). A target that is gone has no label.
 */
export type ReportTargetState = 'active' | 'blocked' | 'deactivated';

/**
 * „Souvislosti“ of the expanded row (#71, Figma S-01d): an event's date, place and occupancy, a
 * group's members, how long a user has had the account. A rating's are in `rating`.
 */
export type TargetContext =
  | {
      kind: 'event';
      startsAt: Date;
      locality: string;
      approvedCount: number;
      maxParticipants: number | null;
      status: 'published' | 'cancelled' | 'hidden';
    }
  | { kind: 'group'; members: number }
  | { kind: 'user'; since: Date };

/**
 * Whom „Zablokovat …“ blocks (#71): the event's organizer, the group's founding admin, the
 * rating's author, the reported user. `isAdmin`: the superadmin can't be blocked.
 */
export type Responsible = QueuePerson & {
  role: 'organizer' | 'admin' | 'author' | 'self';
  isAdmin: boolean;
};

export type Target = {
  /**
   * The event's title, the user's or the group's name, a rating's event title; null once it is
   * gone: deleted, a deleted account (review #545), a rating the superadmin deleted.
   */
  targetLabel: string | null;
  targetState: ReportTargetState;
  /** A reported rating with its text (#67); null for the other targets and a gone rating. */
  rating: ReportedRating | null;
  context: TargetContext | null;
  /** Null once the target or that person is gone. */
  responsible: Responsible | null;
};

export const GONE: Target = {
  targetLabel: null,
  targetState: 'active',
  rating: null,
  context: null,
  responsible: null,
};

const personSelect = {
  id: true,
  name: true,
  role: true,
  deletedAt: true,
  blockedAt: true,
} as const;

type PersonRow = {
  id: string;
  name: string;
  role: string;
  deletedAt: Date | null;
  blockedAt: Date | null;
};

const toPerson = (row: PersonRow): QueuePerson => ({
  id: row.id,
  name: row.name,
  isGone: row.deletedAt !== null || row.blockedAt !== null,
});

/** The person to block, unless they are already blocked or gone: nothing to block then. */
const toResponsible = (
  row: PersonRow | undefined,
  role: Responsible['role'],
): Responsible | null =>
  row && row.deletedAt === null && row.blockedAt === null
    ? { ...toPerson(row), role, isAdmin: row.role === 'admin' }
    : null;

export const targetKey = (type: string, id: string): string => `${type}:${id}`;

const idsOf = (
  refs: readonly { targetType: ReportTargetType; targetId: string }[],
  type: ReportTargetType,
): string[] => [
  ...new Set(
    refs.filter((ref) => ref.targetType === type).map((ref) => ref.targetId),
  ),
];

/** What each reported target is now, by `type:id`; a target that is gone isn't there. */
export const loadTargets = async (
  prisma: PrismaService,
  refs: readonly { targetType: ReportTargetType; targetId: string }[],
): Promise<Map<string, Target>> => {
  const [events, users, groups, ratings, participantRatings] =
    await Promise.all([
      // a deleted event is gone: its detail is 404 to the superadmin too and it can't be
      // put back, so the queue says „už neexistuje“ with no link (review #605)
      prisma.event.findMany({
        where: { id: { in: idsOf(refs, 'event') }, status: { not: 'deleted' } },
        select: {
          id: true,
          title: true,
          status: true,
          startsAt: true,
          maxParticipants: true,
          offAppCount: true,
          locality: { select: { name: true } },
          organizer: { select: personSelect },
          _count: {
            select: { participations: { where: { status: 'approved' } } },
          },
        },
      }),
      prisma.user.findMany({
        where: { id: { in: idsOf(refs, 'user') } },
        select: { ...personSelect, createdAt: true },
      }),
      prisma.group.findMany({
        where: { id: { in: idsOf(refs, 'group') } },
        select: {
          id: true,
          name: true,
          status: true,
          // the founding admin first: with several, „Zablokovat správce“ means the founder
          members: {
            where: { role: 'admin', status: 'active' },
            orderBy: { createdAt: 'asc' },
            take: 1,
            select: { user: { select: personSelect } },
          },
          _count: { select: { members: { where: { status: 'active' } } } },
        },
      }),
      prisma.rating.findMany({
        where: { id: { in: idsOf(refs, 'rating') }, deletedAt: null },
        select: {
          id: true,
          eventStars: true,
          organizerStars: true,
          comment: true,
          user: { select: personSelect },
          event: { select: { id: true, title: true } },
        },
      }),
      prisma.participantRating.findMany({
        where: {
          id: { in: idsOf(refs, 'participant_rating') },
          deletedAt: null,
        },
        select: {
          id: true,
          stars: true,
          comment: true,
          event: {
            select: {
              id: true,
              title: true,
              visibility: true,
              organizer: { select: personSelect },
            },
          },
          participation: { select: { user: { select: personSelect } } },
        },
      }),
    ]);
  const entries: [string, Target][] = [
    ...events.map((event): [string, Target] => [
      targetKey('event', event.id),
      {
        targetLabel: event.title,
        // a deactivated event's detail is open to the superadmin, with „Obnovit“
        targetState: event.status === 'hidden' ? 'deactivated' : 'active',
        rating: null,
        context: {
          kind: 'event',
          startsAt: event.startsAt,
          locality: event.locality.name,
          approvedCount: event._count.participations + event.offAppCount,
          maxParticipants: event.maxParticipants,
          status: event.status as 'published' | 'cancelled' | 'hidden',
        },
        responsible: toResponsible(event.organizer, 'organizer'),
      },
    ]),
    // a deleted account stays as „Smazaný uživatel“: the queue says it is gone (review #545)
    ...users
      .filter((user) => user.deletedAt === null)
      .map((user): [string, Target] => [
        targetKey('user', user.id),
        {
          targetLabel: user.name,
          targetState: user.blockedAt === null ? 'active' : 'blocked',
          rating: null,
          context: { kind: 'user', since: user.createdAt },
          responsible: toResponsible(user, 'self'),
        },
      ]),
    ...groups.map((group): [string, Target] => [
      targetKey('group', group.id),
      {
        targetLabel: group.name,
        targetState: group.status === 'active' ? 'active' : 'deactivated',
        rating: null,
        context: { kind: 'group', members: group._count.members },
        responsible: toResponsible(group.members[0]?.user, 'admin'),
      },
    ]),
    ...ratings.map((rating): [string, Target] => [
      targetKey('rating', rating.id),
      {
        targetLabel: rating.event.title,
        targetState: 'active',
        rating: {
          stars: rating.eventStars,
          organizerStars: rating.organizerStars,
          comment: rating.comment,
          author: toPerson(rating.user),
          participant: null,
          isOnPublicProfile: false,
          event: rating.event,
        },
        context: null,
        responsible: toResponsible(rating.user, 'author'),
      },
    ]),
    ...participantRatings.map((rating): [string, Target] => [
      targetKey('participant_rating', rating.id),
      {
        targetLabel: rating.event.title,
        targetState: 'active',
        rating: {
          stars: rating.stars,
          organizerStars: null,
          comment: rating.comment,
          author: toPerson(rating.event.organizer),
          participant: toPerson(rating.participation.user),
          isOnPublicProfile: rating.event.visibility === 'public',
          event: { id: rating.event.id, title: rating.event.title },
        },
        context: null,
        responsible: toResponsible(rating.event.organizer, 'author'),
      },
    ]),
  ];
  return new Map(entries);
};
