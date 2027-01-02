import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import type { FreedPlace } from '@/modules/event/repositories/assign-freed-places';
import {
  cancelHiddenEvents,
  cancelPublishedEvents,
} from '@/modules/event/repositories/cancel-events';
import { withdrawFromMembersOnlyEvents } from '@/modules/event/repositories/former-member-participations';
import { lockEvents } from '@/modules/event/repositories/lock-events';
import {
  AnnouncementInput,
  AnnouncementRefusal,
  GroupAnnouncement,
} from '@/modules/group/domain/announcement';
import {
  GROUP_INACTIVE_CANCEL_REASON,
  GroupDetail,
  GroupFilters,
  GroupInput,
  GroupPatch,
  GroupSummary,
  Membership,
  MembershipStatus,
  MyGroup,
  orderGroupsByName,
  RecruitingGroup,
} from '@/modules/group/domain/group';
import { matchesGroupSearch } from '@/modules/group/domain/group-search';
import {
  GroupMemberEntry,
  GroupMembers,
} from '@/modules/group/domain/membership';
import {
  rankSimilarGroups,
  SIMILAR_GROUPS_SHOWN,
} from '@/modules/group/domain/similar-groups';
import {
  RatingSummary,
  summarizeTotals,
} from '@/modules/rating/domain/rating-summary';
import { buildOrganizerRatingsWhere } from '@/modules/rating/repositories/organizer-ratings-where';
import {
  isSuperadmin,
  SUPERADMIN_ACCOUNT_SELECT,
} from '@/shared/auth/domain/superadmin';
import { createImage, deleteImage } from '@/shared/image/image-records';
import { NewImage } from '@/shared/image/uploaded-image';
import { requestMessageFor } from '@/shared/request-message/request-message';
import { Injectable } from '@nestjs/common';
import {
  buildActiveGroupsWhere,
  upcomingGroupEventWhere,
} from './active-groups-where';
import { buildMyGroupsWhere } from './my-groups-where';
import { buildRecruitingGroupsWhere } from './recruiting-groups-where';

const summaryInclude = {
  activity: { include: { category: true } },
  locality: true,
  // pending requests and blocked members are not members yet / any more
  _count: { select: { members: { where: { status: 'active' } } } },
} satisfies Prisma.GroupInclude;

type SummaryRow = Prisma.GroupGetPayload<{ include: typeof summaryInclude }>;

const detailInclude = {
  ...summaryInclude,
  members: {
    where: { role: 'admin', status: 'active' },
    select: { user: { select: { id: true, name: true, nickname: true } } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.GroupInclude;

type DetailRow = Prisma.GroupGetPayload<{ include: typeof detailInclude }>;

const announcementSelect = {
  id: true,
  subject: true,
  body: true,
  createdAt: true,
  sender: { select: { id: true, name: true, nickname: true } },
} satisfies Prisma.GroupAnnouncementSelect;

const toSummary = (group: SummaryRow): GroupSummary => ({
  id: group.id,
  name: group.name,
  type: group.type,
  activity: {
    id: group.activity.id,
    slug: group.activity.slug,
    name: group.activity.name,
    category: {
      id: group.activity.category.id,
      slug: group.activity.category.slug,
      name: group.activity.category.name,
      icon: group.activity.category.icon,
    },
  },
  locality: {
    id: group.locality.id,
    slug: group.locality.slug,
    name: group.locality.name,
  },
  memberCount: group._count.members,
  imageKey: group.imageKey,
  recruitingPaused: group.recruitingPaused,
});

/**
 * `transferAdmin`, `leaveGroup`, `replaceImage` and `createAnnouncement` lock
 * the group's row first and decide under it: leaving and handing over so the
 * group never loses its last admin (B-054), a photo and an announcement so
 * they don't cross a deactivation. The other membership writes (joining,
 * requests, removing, blocking) take no group lock: each changes one
 * membership row, kept by its unique key or only while the row is still what
 * the service saw (removing and blocking also withdraw the person from the
 * group's events, under those events' locks).
 * Why, and the order of the locks: docs/adr/0002-zamek-skupiny.md.
 */
@Injectable()
export class GroupRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Active groups, by name, at most `limit`. */
  async findActiveGroups(query: {
    filters: GroupFilters;
    limit: number;
  }): Promise<GroupSummary[]> {
    // Czech order (#370): the database's collation puts Š after Z, so the names
    // are ordered here and only the first `limit` are loaded whole. The first
    // query reads every matching group's id and name: fine for hundreds of
    // groups. If it ever isn't, give `Group.name` the ICU collation
    // `cs-CZ-x-icu` in a migration and go back to one query with orderBy + take.
    // The search (#535) ignores diacritics, which the database can't: it reads
    // the descriptions of the candidates too and keeps the matching ones.
    const { q } = query.filters;
    const isSearch = Boolean(q?.trim());
    const candidates = await this.prisma.group.findMany({
      where: buildActiveGroupsWhere(query.filters),
      select: {
        id: true,
        name: true,
        description: isSearch,
        activity: isSearch ? { select: { name: true, keywords: true } } : false,
      },
    });
    const matching = isSearch
      ? candidates.filter((group) =>
          matchesGroupSearch(
            {
              name: group.name,
              description: group.description ?? null,
              activity: group.activity ?? undefined,
            },
            q!,
          ),
        )
      : candidates;
    return this.summariesInOrder(
      orderGroupsByName(matching)
        .slice(0, query.limit)
        .map(({ id }) => id),
    );
  }

  /** The summaries of `ids`, in that order; a group deleted since drops out. */
  private async summariesInOrder(ids: string[]): Promise<GroupSummary[]> {
    if (!ids.length) return [];
    const groups = await this.prisma.group.findMany({
      where: { id: { in: ids } },
      include: summaryInclude,
    });
    const byId = new Map(groups.map((group) => [group.id, group]));
    return ids.flatMap((id) => {
      const group = byId.get(id);
      return group ? [toSummary(group)] : [];
    });
  }

  /**
   * „Podobné skupiny“ (#361) of a group: the active groups of the same activity that recruit (the
   * catalog's rule, `buildActiveGroupsWhere`), the same locality first, then the nearest, at most
   * `SIMILAR_GROUPS_SHOWN` (`rankSimilarGroups`). Null for a group that doesn't exist; a
   * deactivated group still has similar ones — they are the way on from its page.
   */
  async findSimilarGroups(groupId: string): Promise<GroupSummary[] | null> {
    const source = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: {
        id: true,
        activityId: true,
        localityId: true,
        locality: { select: { lat: true, lng: true } },
      },
    });
    if (!source) return null;
    const candidates = await this.prisma.group.findMany({
      where: {
        AND: [
          buildActiveGroupsWhere({ activityIds: [source.activityId] }),
          { id: { not: source.id } },
        ],
      },
      select: {
        id: true,
        name: true,
        localityId: true,
        locality: { select: { lat: true, lng: true } },
      },
    });
    return this.summariesInOrder(
      rankSimilarGroups(
        {
          id: source.id,
          activityId: source.activityId,
          localityId: source.localityId,
          place: source.locality,
        },
        candidates.map((group) => ({
          id: group.id,
          name: group.name,
          localityId: group.localityId,
          place: group.locality,
        })),
        SIMILAR_GROUPS_SHOWN,
      ),
    );
  }

  /**
   * Groups that meet and look for members (#182), each with the start of its
   * next event; unordered, the landing page orders them. At most `limit`.
   */
  async findRecruitingGroups(query: {
    localityId?: string;
    viewerId: string | null;
    now: Date;
    limit: number;
  }): Promise<RecruitingGroup[]> {
    const groups = await this.prisma.group.findMany({
      where: buildRecruitingGroupsWhere(query, query.now),
      include: {
        ...summaryInclude,
        events: {
          where: upcomingGroupEventWhere(query.now),
          select: { startsAt: true },
          orderBy: { startsAt: 'asc' },
          take: 1,
        },
      },
      orderBy: { id: 'asc' },
      take: query.limit,
    });
    return groups.flatMap((group) => {
      const [next] = group.events;
      // the where guarantees one; a race with a cancellation drops the group
      return next ? [{ ...toSummary(group), nextEventAt: next.startsAt }] : [];
    });
  }

  /**
   * „Moje skupiny“ (B-056), each with my own membership and, in a group I run, the
   * requests waiting (#304), counted by the database for those groups only; the
   * service sorts them.
   */
  async findMyGroups(userId: string): Promise<MyGroup[]> {
    const groups = await this.prisma.group.findMany({
      where: buildMyGroupsWhere(userId),
      include: {
        ...summaryInclude,
        members: { where: { userId }, select: { role: true, status: true } },
      },
    });
    const running = groups
      .filter(
        ({ members: [mine] }) =>
          mine?.role === 'admin' && mine.status === 'active',
      )
      .map((group) => group.id);
    // no message: that stays in the management (#175)
    const waiting =
      running.length === 0
        ? []
        : await this.prisma.groupMember.groupBy({
            by: ['groupId'],
            where: { groupId: { in: running }, status: 'pending' },
            _count: { _all: true },
          });
    const waitingByGroup = new Map(
      waiting.map((row) => [row.groupId, row._count._all]),
    );
    return groups.flatMap((group) => {
      const [membership] = group.members;
      // the where clause guarantees an active or pending membership
      if (
        !membership ||
        (membership.status !== 'active' && membership.status !== 'pending')
      ) {
        return [];
      }
      return [
        {
          ...toSummary(group),
          membership: { role: membership.role, status: membership.status },
          pendingRequests: running.includes(group.id)
            ? (waitingByGroup.get(group.id) ?? 0)
            : null,
        },
      ];
    });
  }

  /**
   * Any group by id, deactivated ones too (a shared link keeps working),
   * with the viewer's own membership when they are signed in.
   */
  async findGroupById(
    id: string,
    viewerId: string | null = null,
  ): Promise<GroupDetail | null> {
    const [group, viewerMembership] = await Promise.all([
      this.findGroupRow(id),
      viewerId ? this.findMembership(id, viewerId) : null,
    ]);
    if (!group) return null;
    return {
      ...toSummary(group),
      description: group.description,
      status: group.status,
      admins: group.members.map((member) => member.user),
      viewerMembership,
      updatedAt: group.updatedAt,
    };
  }

  /**
   * The group's rating as an organizer: the average of all its events,
   * members-only ones too, as only the number shows, counted by the
   * database. Never who gave it or at which event.
   */
  async findRating(groupId: string): Promise<RatingSummary> {
    const totals = await this.prisma.rating.aggregate({
      where: buildOrganizerRatingsWhere({ userIds: [], groupIds: [groupId] }),
      _sum: { organizerStars: true },
      _count: { _all: true },
    });
    return summarizeTotals(totals._sum.organizerStars ?? 0, totals._count._all);
  }

  /** Whether the user is the superadmin (#71): only they see a group they deactivated. */
  async isSuperadmin(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SUPERADMIN_ACCOUNT_SELECT,
    });
    return isSuperadmin(user);
  }

  private findGroupRow(id: string): Promise<DetailRow | null> {
    return this.prisma.group.findUnique({
      where: { id },
      include: detailInclude,
    });
  }

  /**
   * The viewer's membership in each of the given groups (QA-05), in one query
   * for the whole list: group id → membership. A group without one isn't there.
   */
  async findViewerMemberships(
    groupIds: string[],
    userId: string,
  ): Promise<Map<string, Membership>> {
    if (groupIds.length === 0) return new Map();
    const rows = await this.prisma.groupMember.findMany({
      where: { groupId: { in: groupIds }, userId },
      select: { groupId: true, role: true, status: true },
    });
    return new Map(
      rows.map(({ groupId, role, status }) => [groupId, { role, status }]),
    );
  }

  async findMembership(
    groupId: string,
    userId: string,
  ): Promise<Membership | null> {
    return this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { role: true, status: true },
    });
  }

  async countActiveAdmins(groupId: string): Promise<number> {
    return this.prisma.groupMember.count({
      where: { groupId, role: 'admin', status: 'active' },
    });
  }

  /**
   * Writes the membership unless the user already has one: false when a
   * second „Přidat se“ at the same moment got there first (S-3, #226). The
   * unique key decides it in the database, so the loser gets no 500.
   */
  async createMembership(
    groupId: string,
    userId: string,
    status: Extract<MembershipStatus, 'active' | 'pending'>,
    message: string | null = null,
  ): Promise<boolean> {
    const { count } = await this.prisma.groupMember.createMany({
      data: {
        groupId,
        userId,
        role: 'member',
        status,
        // only a request carries a message for the admins (#175)
        message: requestMessageFor(status, message),
      },
      skipDuplicates: true,
    });
    return count > 0;
  }

  /**
   * Removes the request only while it still waits (S-3, #226), so the user
   * can ask again; false when another admin decided it meanwhile, and a
   * member approved a moment ago stays.
   */
  async rejectRequest(groupId: string, userId: string): Promise<boolean> {
    const { count } = await this.prisma.groupMember.deleteMany({
      where: { groupId, userId, status: 'pending' },
    });
    return count > 0;
  }

  /**
   * Approves the request only while it still waits, checked in the write
   * itself (S-3, #226): false when another admin decided it meanwhile.
   */
  async approveRequest(groupId: string, userId: string): Promise<boolean> {
    const { count } = await this.prisma.groupMember.updateMany({
      where: { groupId, userId, status: 'pending' },
      data: { status: 'active' },
    });
    return count > 0;
  }

  /**
   * The admin hands the group over (#466): the member becomes an admin and
   * the giver a member, in one transaction under the group's lock, and only
   * while both still are what the decision saw — false when either changed
   * meanwhile (the member left, the giver was handed over already), and
   * nothing is written then. The group's upcoming events the giver organizes
   * pass to the new admin in the same transaction (review #509).
   */
  async transferAdmin(
    groupId: string,
    fromUserId: string,
    toUserId: string,
    at: Date = new Date(),
  ): Promise<boolean> {
    return this.prisma
      .$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${groupId} FOR UPDATE`;
        const promoted = await tx.groupMember.updateMany({
          where: {
            groupId,
            userId: toUserId,
            status: 'active',
            role: 'member',
          },
          data: { role: 'admin' },
        });
        const stepped = await tx.groupMember.updateMany({
          where: {
            groupId,
            userId: fromUserId,
            status: 'active',
            role: 'admin',
          },
          data: { role: 'member' },
        });
        if (promoted.count === 0 || stepped.count === 0) {
          // undo both: a rejected transaction writes nothing
          throw new AdminTransferConflict();
        }
        // who manages an event doesn't wait for a place on it
        await tx.eventWaitlist.deleteMany({
          where: { userId: toUserId, event: { groupId } },
        });
        // the group's upcoming events the giver runs go with the group (review #509): the
        // new admin manages them and hears of their requests; the giver may then leave
        const handedOver: Prisma.EventWhereInput = {
          groupId,
          organizerUserId: fromUserId,
          status: { in: ['published', 'hidden'] },
          startsAt: { gt: at },
        };
        const events = await tx.event.findMany({
          where: handedOver,
          select: { id: true },
        });
        await lockEvents(
          tx,
          events.map(({ id }) => id),
        );
        await tx.event.updateMany({
          where: handedOver,
          data: { organizerUserId: toUserId },
        });
        return true;
      })
      .catch((error: unknown) => {
        if (error instanceof AdminTransferConflict) return false;
        throw error;
      });
  }

  /**
   * Leaving the group or withdrawing a request (US-17): the row goes, and in
   * the same transaction the places and requests on the group's upcoming
   * members-only events, which the user no longer sees (#266). Returns the
   * events where an approved place was freed, once the transaction has
   * committed. A request an admin rejected at the same moment is gone
   * already: that ends the same, with nothing freed, not a 500 (S-3,
   * review #400). So is a block at the same moment: the row is only deleted
   * while it is still a membership or a request, a block stays (QA-A073).
   *
   * Under the group's lock, as `transferAdmin` (#594, BE-1): of two admins
   * leaving at once the first writes, and the second counts the admins left
   * only after it — `null` when this one is the last active admin, nothing
   * written (the service answers LAST_ADMIN). The check before the call is
   * only the quick answer; this one decides.
   */
  async leaveGroup(
    groupId: string,
    userId: string,
    at: Date,
  ): Promise<FreedPlace[] | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${groupId} FOR UPDATE`;
      const own = await tx.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId } },
        select: { role: true, status: true },
      });
      if (own?.role === 'admin' && own.status === 'active') {
        const others = await tx.groupMember.count({
          where: {
            groupId,
            role: 'admin',
            status: 'active',
            userId: { not: userId },
          },
        });
        if (others === 0) return null;
      }
      const { count } = await tx.groupMember.deleteMany({
        where: { groupId, userId, status: { in: ['active', 'pending'] } },
      });
      if (count === 0) return [];
      // a withdrawn request no longer lights the admins' bells (QA-A256); read, not deleted:
      // the row still tells a request sent again that they heard of it (QA-A166)
      await tx.notification.updateMany({
        where: {
          type: 'group_join_request',
          targetType: 'group',
          targetId: groupId,
          actorId: userId,
          readAt: null,
        },
        data: { readAt: at },
      });
      return withdrawFromMembersOnlyEvents(tx, groupId, userId, at);
    });
  }

  /**
   * „Odebrat ze skupiny“ (#63): the active member's row goes, as when they
   * leave, and so do their places on the group's upcoming members-only events
   * (#266) — in one transaction, only while they are still an active member
   * (S-3): null and nothing written when they left, were blocked or became an
   * admin meanwhile. Returns the events where an approved place was freed.
   */
  async removeMember(
    groupId: string,
    userId: string,
    at: Date,
  ): Promise<FreedPlace[] | null> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.groupMember.deleteMany({
        where: { groupId, userId, status: 'active', role: 'member' },
      });
      if (count === 0) return null;
      return withdrawFromMembersOnlyEvents(tx, groupId, userId, at);
    });
  }

  /**
   * „Zablokovat“ (#63): an active member or a waiting request becomes
   * `blocked`, and in the same transaction the user gives up every upcoming
   * event of the group, public ones too: they no longer see them (team
   * decision 4. 12.). Only while the row is still what the decision saw
   * (S-3): null when it changed meanwhile. A request's message goes, it was
   * for the admins' decision. Returns the events where an approved place
   * was freed.
   */
  async blockMember(
    groupId: string,
    userId: string,
    at: Date,
  ): Promise<FreedPlace[] | null> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.groupMember.updateMany({
        where: {
          groupId,
          userId,
          status: { in: ['active', 'pending'] },
          role: 'member',
        },
        data: { status: 'blocked', message: null },
      });
      if (count === 0) return null;
      return withdrawFromMembersOnlyEvents(tx, groupId, userId, at, 'all');
    });
  }

  /**
   * „Odblokovat“ (#63): the blocked row goes, so the user may join or ask
   * again; false when another admin unblocked them meanwhile.
   */
  async unblockMember(groupId: string, userId: string): Promise<boolean> {
    const { count } = await this.prisma.groupMember.deleteMany({
      where: { groupId, userId, status: 'blocked' },
    });
    return count > 0;
  }

  /**
   * Deactivates the group, removes its waiting requests and cancels its
   * upcoming events with a reason (B-051, B-055), in one write. Past events
   * stay as they are, in the group's history. Upcoming events the superadmin
   * deactivated are cancelled too (#308, review #380): restoring one later
   * would publish an event of an inactive group, and a cancelled event can't
   * be restored (409 EVENT_NOT_HIDDEN). Returns the published events it
   * cancelled, so their people hear of it as of any cancel (#463), and who
   * was waiting with a request, so they hear it ended (QA-A097); null and
   * nothing written when the group is not active (any more).
   */
  async deactivateGroup(
    id: string,
    at: Date,
  ): Promise<{ cancelled: string[]; requesters: string[] } | null> {
    return this.prisma.$transaction(async (tx) => {
      // only an active group: two admins at the same moment deactivate it once,
      // and its members hear of it once (#463)
      const { count } = await tx.group.updateMany({
        where: { id, status: 'active' },
        data: { status: 'inactive', deactivatedAt: at },
      });
      if (count === 0) return null;
      // read before the delete: the rows are gone once the notification is prepared
      const waiting = await tx.groupMember.findMany({
        where: { groupId: id, status: 'pending' },
        select: { userId: true },
      });
      await tx.groupMember.deleteMany({
        where: { groupId: id, status: 'pending' },
      });
      // no event joins them meanwhile: creating one takes the group's lock
      const upcoming = await tx.event.findMany({
        where: {
          groupId: id,
          status: { in: ['published', 'hidden'] },
          startsAt: { gt: at },
        },
        select: { id: true },
      });
      await lockEvents(
        tx,
        upcoming.map((event) => event.id),
      );
      const cancelled = await cancelPublishedEvents(
        tx,
        { groupId: id },
        GROUP_INACTIVE_CANCEL_REASON,
        at,
      );
      await cancelHiddenEvents(
        tx,
        { groupId: id },
        GROUP_INACTIVE_CANCEL_REASON,
        at,
      );
      return {
        cancelled,
        requesters: waiting.map((member) => member.userId),
      };
    });
  }

  /**
   * Sets the group's own photo (#77), or with `null` removes it; the previous
   * one is deleted. Under the group's lock: a group deactivated meanwhile
   * keeps its photo (`inactive`). Null when there is no such group.
   */
  async replaceImage(
    id: string,
    image: NewImage | null,
  ): Promise<'ok' | 'inactive' | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${id} FOR UPDATE`;
      const group = await tx.group.findUnique({
        where: { id },
        select: { status: true, imageKey: true },
      });
      if (!group) return null;
      if (group.status !== 'active') return 'inactive';
      const imageKey = image ? await createImage(tx, image) : null;
      await tx.group.update({ where: { id }, data: { imageKey } });
      if (group.imageKey) await deleteImage(tx, group.imageKey);
      return 'ok';
    });
  }

  /**
   * Pending requests, active members and blocked users (#63) for the group's
   * management (D-07).
   */
  async findMembers(groupId: string): Promise<GroupMembers> {
    const rows = await this.prisma.groupMember.findMany({
      where: { groupId },
      select: {
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        message: true,
        joinedVia: true,
        user: { select: { id: true, name: true, nickname: true } },
      },
      // admins first among members (D-07: „Správce skupiny“ on top)
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
    const entry = (row: (typeof rows)[number]): GroupMemberEntry => ({
      userId: row.user.id,
      name: row.user.name,
      nickname: row.user.nickname,
      role: row.role,
      since: row.createdAt,
      // the message belongs to the request; a member's old one stays unsaid
      message: row.status === 'pending' ? row.message : null,
      // #352: only an active member's way in tells the admins anything
      joinedVia: row.status === 'active' ? row.joinedVia : null,
    });
    return {
      requests: rows
        .filter((row) => row.status === 'pending')
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map(entry),
      members: rows.filter((row) => row.status === 'active').map(entry),
      // blocked when the row last changed; the newest block on top
      blocked: rows
        .filter((row) => row.status === 'blocked')
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map((row) => ({ ...entry(row), since: row.updatedAt })),
    };
  }

  /** The group's announcements, newest first, at most `limit` (#194). */
  async findAnnouncements(
    groupId: string,
    limit: number,
  ): Promise<GroupAnnouncement[]> {
    return this.prisma.groupAnnouncement.findMany({
      where: { groupId },
      select: announcementSelect,
      // id breaks ties of two in the same millisecond
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
  }

  /** How many announcements the group has sent in all (the count in the section's heading). */
  async countAnnouncements(groupId: string): Promise<number> {
    return this.prisma.groupAnnouncement.count({ where: { groupId } });
  }

  /** How many announcements the group has sent since `since` (the daily limit). */
  async countAnnouncementsSince(groupId: string, since: Date): Promise<number> {
    return this.prisma.groupAnnouncement.count({
      where: { groupId, createdAt: { gte: since } },
    });
  }

  /**
   * Writes the announcement under a row lock on the group, like a group's
   * event (review #264): a deactivation or another announcement at the same
   * moment waits, so `decide` sees the state that holds when it is written
   * and the daily limit can't be overrun by two clicks at once.
   */
  async createAnnouncement(
    groupId: string,
    senderId: string,
    input: AnnouncementInput,
    since: Date,
    decide: (state: {
      groupStatus: 'active' | 'inactive' | 'hidden';
      sentToday: number;
    }) => { ok: true } | { ok: false; refusal: AnnouncementRefusal },
  ): Promise<
    | { ok: true; announcement: GroupAnnouncement }
    | { ok: false; refusal: AnnouncementRefusal }
  > {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${groupId} FOR UPDATE`;
      const [group, sentToday] = await Promise.all([
        tx.group.findUniqueOrThrow({
          where: { id: groupId },
          select: { status: true },
        }),
        tx.groupAnnouncement.count({
          where: { groupId, createdAt: { gte: since } },
        }),
      ]);
      const decision = decide({ groupStatus: group.status, sentToday });
      if (!decision.ok) return decision;
      const announcement = await tx.groupAnnouncement.create({
        data: { groupId, senderId, ...input },
        select: announcementSelect,
      });
      return { ok: true, announcement };
    });
  }

  async isActiveAdmin(groupId: string, userId: string): Promise<boolean> {
    const count = await this.prisma.groupMember.count({
      where: { groupId, userId, role: 'admin', status: 'active' },
    });
    return count > 0;
  }

  /** Whether the catalog has these ids; checked before writing, so a bad id is a 400, not a foreign key error. */
  async catalogHas(ids: {
    activityId?: string;
    localityId?: string;
  }): Promise<{ activity: boolean; locality: boolean }> {
    const [activityCount, localityCount] = await Promise.all([
      ids.activityId
        ? this.prisma.activity.count({ where: { id: ids.activityId } })
        : 1,
      ids.localityId
        ? this.prisma.locality.count({ where: { id: ids.localityId } })
        : 1,
    ]);
    return { activity: activityCount > 0, locality: localityCount > 0 };
  }

  /** Creates the group with its founder as the first admin, in one write. */
  async createGroup(input: GroupInput, founderId: string): Promise<string> {
    const group = await this.prisma.group.create({
      data: {
        ...input,
        members: {
          create: { userId: founderId, role: 'admin', status: 'active' },
        },
      },
      select: { id: true },
    });
    return group.id;
  }

  /**
   * `approvePending`: the group became public, where only joining is approved,
   * so the waiting requests become members in the same write. Returns who
   * was let in that way, so each of them hears of it (QA-A094); null, writing
   * nothing, when the group was saved since `expectedUpdatedAt` (QA-A434):
   * another admin's newer change isn't silently undone.
   */
  async updateGroup(
    id: string,
    patch: GroupPatch,
    {
      approvePending = false,
      expectedUpdatedAt,
    }: { approvePending?: boolean; expectedUpdatedAt?: Date } = {},
  ): Promise<string[] | null> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.group.updateMany({
        where: {
          id,
          ...(expectedUpdatedAt ? { updatedAt: expectedUpdatedAt } : {}),
        },
        data: patch,
      });
      if (count === 0) return null;
      if (!approvePending) return [];
      const approved = await tx.groupMember.updateManyAndReturn({
        where: { groupId: id, status: 'pending' },
        data: { status: 'active' },
        select: { userId: true },
      });
      return approved.map((member) => member.userId);
    });
  }
}

/** Rolls the hand-over back when either side changed meanwhile (#466). */
class AdminTransferConflict extends Error {}
