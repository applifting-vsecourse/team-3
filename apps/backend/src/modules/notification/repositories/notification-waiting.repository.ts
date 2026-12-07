import { PrismaService } from '@/core/prisma/prisma.service';
import { hasFreePlace } from '@/modules/notification/domain/place-freed';
import {
  ACTIONABLE_TYPES,
  ActionableType,
  decisionFor,
  OpenActions,
  pairKey,
  stillWaiting,
  WaitingDecision,
} from '@/modules/notification/domain/waiting';
import {
  PersonNameRow,
  personNameSelect,
} from '@/modules/person/domain/person-name';
import { Injectable } from '@nestjs/common';
import { StoredNotification } from './notification-center.repository';

/**
 * How many of the newest actionable upozornění are looked at: the bell asks every minute, and a
 * request still open behind 200 newer ones is rare. Older ones don't wait here (README).
 */
export const WAITING_CANDIDATE_LIMIT = 200;

/**
 * What a row's buttons decide, with who asked (to be named as the recipient may see them, #346)
 * and, for a group, whether it recruits now (#606: what a rejected applicant can do).
 */
export type StoredDecision = WaitingDecision & {
  person: PersonNameRow;
  recruitingPaused: boolean;
};

/** A waiting upozornění with what its buttons decide. */
export type WaitingNotification = StoredNotification & {
  decision: StoredDecision | null;
};

type Candidate = StoredNotification & {
  type: ActionableType;
  actorId: string | null;
};

const unique = (values: (string | null)[]): string[] => [
  ...new Set(values.filter((value): value is string => value !== null)),
];

/**
 * „Čeká na tebe“ (N13, #596): the recipient's actionable upozornění that still wait, told by
 * the requests' own tables — a request decided on the event's page no longer waits here.
 * Always the recipient's own, as the rest of the centre.
 */
@Injectable()
export class NotificationWaitingRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The ones still waiting, newest first. The bell asks every minute only to count them
   * (review #705): `withDecisions: false` leaves out who asked and the paused groups, two
   * queries its number doesn't need, and every `decision` is null then.
   */
  async findWaiting(
    userId: string,
    now: Date,
    { withDecisions = true }: { withDecisions?: boolean } = {},
  ): Promise<WaitingNotification[]> {
    const candidates = (await this.prisma.notification.findMany({
      where: { userId, type: { in: [...ACTIONABLE_TYPES] } },
      select: {
        id: true,
        type: true,
        targetId: true,
        actorId: true,
        text: true,
        createdAt: true,
        readAt: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: WAITING_CANDIDATE_LIMIT,
    })) as Candidate[];
    if (candidates.length === 0) return [];
    const open = await this.openActions(userId, candidates, now);
    const waiting = stillWaiting(candidates, open);
    if (!withDecisions) {
      return waiting.map(({ id, type, targetId, text, createdAt, readAt }) => ({
        id,
        type,
        targetId,
        text,
        createdAt,
        readAt,
        decision: null,
      }));
    }
    const decisions = waiting.map(decisionFor);
    const [people, pausedGroups] = await Promise.all([
      this.peopleOf(unique(decisions.map((d) => d?.userId ?? null))),
      this.pausedAmong(
        unique(decisions.map((d) => (d?.kind === 'group' ? d.targetId : null))),
      ),
    ]);
    return waiting.map(({ id, type, targetId, text, createdAt, readAt }, i) => {
      const decision = decisions[i];
      const person = decision ? people.get(decision.userId) : undefined;
      return {
        id,
        type,
        targetId,
        text,
        createdAt,
        readAt,
        decision:
          decision && person
            ? {
                ...decision,
                person,
                recruitingPaused:
                  decision.kind === 'group' &&
                  pausedGroups.has(decision.targetId),
              }
            : null,
      };
    });
  }

  /** Who asked, for the toasts and the rejection's question: „Zamítnuto: Jana N.“. */
  private async peopleOf(
    userIds: string[],
  ): Promise<Map<string, PersonNameRow>> {
    if (userIds.length === 0) return new Map();
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, ...personNameSelect },
    });
    return new Map(users.map((user) => [user.id, user]));
  }

  /** The groups among `groupIds` that don't recruit now (#606). */
  private async pausedAmong(groupIds: string[]): Promise<ReadonlySet<string>> {
    if (groupIds.length === 0) return new Set();
    const groups = await this.prisma.group.findMany({
      where: { id: { in: groupIds }, recruitingPaused: true },
      select: { id: true },
    });
    return new Set(groups.map((group) => group.id));
  }

  private async openActions(
    userId: string,
    candidates: Candidate[],
    now: Date,
  ): Promise<OpenActions> {
    const of = (types: ActionableType[]): Candidate[] =>
      candidates.filter((candidate) => types.includes(candidate.type));
    const eventAsks = of(['request_received']);
    const groupAsks = of(['group_join_request']);
    const friendAsks = of(['friend_request', 'friend_invite_joined_request']);
    const freed = of(['place_freed']);

    const [participations, members, friendships, waitlist] = await Promise.all([
      eventAsks.length === 0
        ? []
        : this.prisma.participation.findMany({
            where: {
              status: 'pending',
              eventId: { in: unique(eventAsks.map((c) => c.targetId)) },
              userId: { in: unique(eventAsks.map((c) => c.actorId)) },
              // a request to an event that started no longer waits (#465); it waits for who
              // manages the event now: its organizer, for a group's event the group's admins
              // too (QA-A330), not the one who handed it over (#466)
              event: {
                status: 'published',
                startsAt: { gt: now },
                OR: [
                  { organizerUserId: userId },
                  {
                    group: {
                      members: {
                        some: { userId, role: 'admin', status: 'active' },
                      },
                    },
                  },
                ],
              },
              user: { blockedAt: null },
            },
            select: { eventId: true, userId: true },
          }),
      groupAsks.length === 0
        ? []
        : this.prisma.groupMember.findMany({
            where: {
              status: 'pending',
              groupId: { in: unique(groupAsks.map((c) => c.targetId)) },
              userId: { in: unique(groupAsks.map((c) => c.actorId)) },
              // only while the recipient is still an admin there (#466)
              group: {
                status: 'active',
                members: {
                  some: { userId, role: 'admin', status: 'active' },
                },
              },
              user: { blockedAt: null },
            },
            select: { groupId: true, userId: true },
          }),
      friendAsks.length === 0
        ? []
        : this.prisma.friendship.findMany({
            where: {
              status: 'pending',
              addresseeId: userId,
              requesterId: { in: unique(friendAsks.map((c) => c.targetId)) },
              // the list of requests leaves them out too (friend-list.ts)
              requester: { blockedAt: null },
            },
            select: { requesterId: true },
          }),
      freed.length === 0
        ? []
        : this.prisma.eventWaitlist.findMany({
            where: {
              userId,
              eventId: { in: unique(freed.map((c) => c.targetId)) },
              event: { status: 'published', startsAt: { gt: now } },
            },
            select: {
              eventId: true,
              event: {
                select: {
                  startsAt: true,
                  maxParticipants: true,
                  offAppCount: true,
                  _count: {
                    select: {
                      participations: { where: { status: 'approved' } },
                    },
                  },
                },
              },
            },
          }),
    ]);

    return {
      eventRequests: new Set(
        participations.map((p) => pairKey(p.eventId, p.userId)),
      ),
      groupRequests: new Set(members.map((m) => pairKey(m.groupId, m.userId))),
      friendRequestsFrom: new Set(friendships.map((f) => f.requesterId)),
      // full again: the place went to someone else meanwhile
      waitlistedEvents: new Set(
        waitlist
          .filter(({ event: { _count, ...event } }) =>
            hasFreePlace(
              { ...event, approvedCount: _count.participations },
              now,
            ),
          )
          .map((w) => w.eventId),
      ),
    };
  }
}
