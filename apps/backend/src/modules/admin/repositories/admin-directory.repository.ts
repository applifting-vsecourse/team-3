import { PrismaService } from '@/core/prisma/prisma.service';
import type { GroupType, Prisma } from '@/generated/prisma/client';
import {
  DIRECTORY_PAGE_SIZE,
  eventDirectoryWhere,
  groupDirectoryWhere,
  hiddenEventOrder,
  pageSegments,
  reasonCounts,
  reportsByResponsibleUser,
  userDirectoryWhere,
  type EventFilter,
  type GroupFilter,
  type OpenReportRef,
  type UserFilter,
} from '@/modules/admin/domain/directory';
import { Injectable } from '@nestjs/common';

/** Someone named in the directory: the superadmin sees the full name, as in the queue. */
export type DirectoryPerson = { id: string; name: string };

/** Open reports of one target: how many and why, the most frequent reason first. */
export type OpenReportsSummary = {
  count: number;
  reasons: { reason: string; count: number }[];
};

/** A superadmin's intervention: when and who; the reason in the detail's history. */
/** `by` is null for a block from before the history kept who (seed, older data). */
export type Intervention = { at: Date; by: DirectoryPerson | null };
/** With its reason: the block's lives only in `moderation_action` (review #676). */
type InterventionWithReason = Intervention & { reason: string };

export type DirectoryEvent = {
  id: string;
  title: string;
  activity: string;
  startsAt: Date;
  locality: string;
  /** Approved participants and people off the app (#556), as every count. */
  approvedCount: number;
  maxParticipants: number | null;
  status: 'published' | 'cancelled' | 'hidden';
  cancelledAt: Date | null;
  organizer: DirectoryPerson;
  group: { id: string; name: string } | null;
  openReports: OpenReportsSummary | null;
  /** The deactivation that holds, null for an event that isn't deactivated. */
  hidden: Intervention | null;
};

export type DirectoryUser = {
  id: string;
  name: string;
  nickname: string;
  email: string;
  createdAt: Date;
  organizedEvents: number;
  adminGroups: number;
  /** Open reports on the user or what they run („4 nahlášení na 3 cíle“). */
  attention: { reports: number; targets: number } | null;
  blocked: Intervention | null;
};

export type DirectoryGroup = {
  id: string;
  name: string;
  activity: string;
  locality: string;
  type: GroupType;
  status: 'active' | 'inactive' | 'hidden';
  deactivatedAt: Date | null;
  members: number;
  admins: DirectoryPerson[];
  openReports: OpenReportsSummary | null;
};

export type DirectorySummary = {
  events: number;
  groups: number;
  users: number;
};

export type DirectoryPage<Item, Filter extends string> = {
  items: Item[];
  total: number;
  page: number;
  pageSize: number;
  /** For the filter chips: how many each filter lists with the same search. */
  counts: Record<Filter, number>;
};

export type HistoryEntry = {
  id: string;
  type: string;
  targetType: string;
  targetId: string;
  /** The event's title, the user's or the group's name; null once it is gone. */
  targetLabel: string | null;
  reason: string;
  at: Date;
  by: DirectoryPerson;
  revertedAt: Date | null;
};

export type ReportQuote = {
  reason: string;
  note: string | null;
  createdAt: Date;
  reporter: DirectoryPerson;
};

export type AdminEventDetail = DirectoryEvent & {
  address: string;
  createdAt: Date;
  cancelReason: string | null;
  organizerSince: Date;
  organizerEvents: number;
  organizerGroups: number;
  /** The organizer's other deactivated events („Organizátor: 1 deaktivovaná akce“). */
  organizerHidden: { id: string; title: string }[];
  /** A blocked organizer's profile is „nenalezeno“ for everyone: no link to it. */
  organizerBlocked: boolean;
  reports: ReportQuote[];
  history: HistoryEntry[];
};

export type AdminUserDetail = DirectoryUser & {
  blockedReason: string | null;
  isAdmin: boolean;
  /** Upcoming and recent events they organize and the groups they run, each with its reports. */
  runs: {
    type: 'event' | 'group';
    id: string;
    title: string;
    /** „skupina · 41 členů“: the group's active members; null for an event. */
    members: number | null;
    /** An event's date, so two of the same name tell apart; null for a group. */
    startsAt: Date | null;
    status: 'published' | 'cancelled' | 'hidden' | 'active' | 'inactive';
    openReports: number;
  }[];
  /** Open reports of the profile itself. */
  reports: ReportQuote[];
  sentReports: number;
  /** Interventions on the user and on what they run, newest first. */
  history: HistoryEntry[];
};

const RUNS_TAKE = 10;
const HISTORY_TAKE = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
/** „Co pořádá“: from a month back, so a just-past reported event is still there. */
const RUNS_SINCE_DAYS = 30;

const person = { select: { id: true, name: true } } as const;

const eventSelect = {
  id: true,
  title: true,
  startsAt: true,
  maxParticipants: true,
  offAppCount: true,
  status: true,
  cancelledAt: true,
  activity: { select: { name: true } },
  locality: { select: { name: true } },
  organizer: person,
  group: { select: { id: true, name: true } },
  _count: {
    select: { participations: { where: { status: 'approved' as const } } },
  },
} satisfies Prisma.EventSelect;

type EventRow = Prisma.EventGetPayload<{ select: typeof eventSelect }>;

/** The directory of „Akce a lidé“ (#353): lists and the panels' details, read-only. */
@Injectable()
export class AdminDirectoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** All open reports, enough to say what they point at (the queue has their text). */
  private openReports(): Promise<(OpenReportRef & { reason: string })[]> {
    return this.prisma.report.findMany({
      where: { status: 'open' },
      select: { targetType: true, targetId: true, reason: true },
    });
  }

  /** How many reports wait: the badge by „Správa“ in the header, on every page. */
  openReportCount(): Promise<number> {
    return this.prisma.report.count({ where: { status: 'open' } });
  }

  /** How many events, groups and users the switch of „Akce a lidé“ has, as its lists count them. */
  async summary(now: Date): Promise<DirectorySummary> {
    const [events, groups, users] = await Promise.all([
      this.prisma.event.count({
        where: eventDirectoryWhere('all', undefined, []),
      }),
      this.prisma.group.count({
        where: groupDirectoryWhere('all', undefined, []),
      }),
      this.prisma.user.count({
        where: userDirectoryWhere('all', undefined, [], now),
      }),
    ]);
    return { events, groups, users };
  }

  async listEvents(
    filter: EventFilter,
    search: string | undefined,
    page: number,
    now: Date,
    localityId?: string,
  ): Promise<DirectoryPage<DirectoryEvent, EventFilter>> {
    const reasons = reasonsByTarget(await this.openReports(), 'event');
    const reportedIds = [...reasons.keys()];
    const where = (f: EventFilter): Prisma.EventWhereInput =>
      eventDirectoryWhere(f, search, reportedIds, localityId);
    const base = where(filter);
    if (filter === 'hidden')
      return this.listHiddenEvents(base, reportedIds, reasons, page, where);
    // reported on top, then the nearest date: the coming ones soonest first, then the past
    const segments: [
      Prisma.EventWhereInput,
      Prisma.EventOrderByWithRelationInput,
    ][] = [
      [{ AND: [base, { id: { in: reportedIds } }] }, { startsAt: 'asc' }],
      [
        {
          AND: [
            base,
            { id: { notIn: reportedIds } },
            { startsAt: { gte: now } },
          ],
        },
        { startsAt: 'asc' },
      ],
      [
        {
          AND: [
            base,
            { id: { notIn: reportedIds } },
            { startsAt: { lt: now } },
          ],
        },
        { startsAt: 'desc' },
      ],
    ];
    const sizes = await Promise.all(
      segments.map(([w]) => this.prisma.event.count({ where: w })),
    );
    const cuts = pageSegments(sizes, page, DIRECTORY_PAGE_SIZE);
    const rows = (
      await Promise.all(
        segments.map(([w, orderBy], index) =>
          cuts[index].take === 0
            ? Promise.resolve([])
            : this.prisma.event.findMany({
                where: w,
                orderBy: [orderBy, { id: 'asc' }],
                skip: cuts[index].skip,
                take: cuts[index].take,
                select: eventSelect,
              }),
        ),
      )
    ).flat();
    const [counts, hidden] = await Promise.all([
      this.eventCounts(where),
      this.interventions(
        'hide_event',
        rows.filter((row) => row.status === 'hidden').map((row) => row.id),
      ),
    ]);
    return {
      items: rows.map((row) => toDirectoryEvent(row, reasons, hidden)),
      total: sizes.reduce((sum, size) => sum + size, 0),
      page,
      pageSize: DIRECTORY_PAGE_SIZE,
      counts,
    };
  }

  /**
   * The deactivated events, the newest deactivation first (`hiddenEventOrder`): its date lives
   * in `moderation_action`, so the order is made here and a page cut from it — there are few.
   */
  private async listHiddenEvents(
    base: Prisma.EventWhereInput,
    reportedIds: string[],
    reasons: Map<string, string[]>,
    page: number,
    where: (f: EventFilter) => Prisma.EventWhereInput,
  ): Promise<DirectoryPage<DirectoryEvent, EventFilter>> {
    const all = await this.prisma.event.findMany({
      where: base,
      select: { id: true, startsAt: true },
    });
    const hiddenAt = new Map(
      [
        ...(await this.interventions(
          'hide_event',
          all.map((event) => event.id),
        )),
      ].map(([id, intervention]) => [id, intervention.at]),
    );
    const ordered = hiddenEventOrder(all, new Set(reportedIds), hiddenAt);
    const pageIds = ordered.slice(
      (page - 1) * DIRECTORY_PAGE_SIZE,
      page * DIRECTORY_PAGE_SIZE,
    );
    const [rows, counts, hidden] = await Promise.all([
      this.prisma.event.findMany({
        where: { id: { in: pageIds } },
        select: eventSelect,
      }),
      this.eventCounts(where),
      this.interventions('hide_event', pageIds),
    ]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return {
      items: pageIds.flatMap((id) => {
        const row = byId.get(id);
        return row ? [toDirectoryEvent(row, reasons, hidden)] : [];
      }),
      total: ordered.length,
      page,
      pageSize: DIRECTORY_PAGE_SIZE,
      counts,
    };
  }

  private async eventCounts(
    where: (filter: EventFilter) => Prisma.EventWhereInput,
  ): Promise<Record<EventFilter, number>> {
    const filters: EventFilter[] = [
      'all',
      'published',
      'hidden',
      'cancelled',
      'reported',
    ];
    const values = await Promise.all(
      filters.map((f) => this.prisma.event.count({ where: where(f) })),
    );
    return Object.fromEntries(
      filters.map((f, index) => [f, values[index]]),
    ) as Record<EventFilter, number>;
  }

  async listUsers(
    filter: UserFilter,
    search: string | undefined,
    page: number,
    now: Date,
  ): Promise<DirectoryPage<DirectoryUser, UserFilter>> {
    const attention = await this.attentionByUser();
    const attentionIds = [...attention.keys()];
    const where = (f: UserFilter): Prisma.UserWhereInput =>
      userDirectoryWhere(f, search, attentionIds, now);
    const base = where(filter);
    const segments: Prisma.UserWhereInput[] = [
      { AND: [base, { id: { in: attentionIds } }] },
      { AND: [base, { id: { notIn: attentionIds } }] },
    ];
    const sizes = await Promise.all(
      segments.map((w) => this.prisma.user.count({ where: w })),
    );
    const cuts = pageSegments(sizes, page, DIRECTORY_PAGE_SIZE);
    const rows = (
      await Promise.all(
        segments.map((w, index) =>
          cuts[index].take === 0
            ? Promise.resolve([])
            : this.prisma.user.findMany({
                where: w,
                // the blocked: the newest block first, what a superadmin looks for (#441)
                orderBy: [
                  filter === 'blocked'
                    ? { blockedAt: 'desc' as const }
                    : { createdAt: 'desc' as const },
                  { id: 'asc' },
                ],
                skip: cuts[index].skip,
                take: cuts[index].take,
                select: userSelect,
              }),
        ),
      )
    ).flat();
    const filters: UserFilter[] = [
      'all',
      'active',
      'blocked',
      'reported',
      'new',
    ];
    const [values, blocked] = await Promise.all([
      Promise.all(
        filters.map((f) => this.prisma.user.count({ where: where(f) })),
      ),
      this.interventions(
        'block_user',
        rows.filter((row) => row.blockedAt).map((row) => row.id),
      ),
    ]);
    return {
      items: rows.map((row) => toDirectoryUser(row, attention, blocked)),
      total: sizes.reduce((sum, size) => sum + size, 0),
      page,
      pageSize: DIRECTORY_PAGE_SIZE,
      counts: Object.fromEntries(
        filters.map((f, index) => [f, values[index]]),
      ) as Record<UserFilter, number>,
    };
  }

  async listGroups(
    filter: GroupFilter,
    search: string | undefined,
    page: number,
  ): Promise<DirectoryPage<DirectoryGroup, GroupFilter>> {
    const reasons = reasonsByTarget(await this.openReports(), 'group');
    const reportedIds = [...reasons.keys()];
    const where = (f: GroupFilter): Prisma.GroupWhereInput =>
      groupDirectoryWhere(f, search, reportedIds);
    const base = where(filter);
    const segments: Prisma.GroupWhereInput[] = [
      { AND: [base, { id: { in: reportedIds } }] },
      { AND: [base, { id: { notIn: reportedIds } }] },
    ];
    const sizes = await Promise.all(
      segments.map((w) => this.prisma.group.count({ where: w })),
    );
    const cuts = pageSegments(sizes, page, DIRECTORY_PAGE_SIZE);
    const rows = (
      await Promise.all(
        segments.map((w, index) =>
          cuts[index].take === 0
            ? Promise.resolve([])
            : this.prisma.group.findMany({
                where: w,
                orderBy: [{ name: 'asc' }, { id: 'asc' }],
                skip: cuts[index].skip,
                take: cuts[index].take,
                select: groupSelect,
              }),
        ),
      )
    ).flat();
    const filters: GroupFilter[] = ['all', 'active', 'inactive', 'reported'];
    const values = await Promise.all(
      filters.map((f) => this.prisma.group.count({ where: where(f) })),
    );
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        activity: row.activity.name,
        locality: row.locality.name,
        type: row.type,
        status: row.status,
        deactivatedAt: row.deactivatedAt,
        members: row._count.members,
        admins: row.members.map((member) => member.user),
        openReports: summary(reasons.get(row.id)),
      })),
      total: sizes.reduce((sum, size) => sum + size, 0),
      page,
      pageSize: DIRECTORY_PAGE_SIZE,
      counts: Object.fromEntries(
        filters.map((f, index) => [f, values[index]]),
      ) as Record<GroupFilter, number>,
    };
  }

  /** The event's panel; null for no such event or a deleted one. */
  async eventDetail(id: string): Promise<AdminEventDetail | null> {
    const row = await this.prisma.event.findFirst({
      where: { id, status: { not: 'deleted' } },
      select: {
        ...eventSelect,
        address: true,
        createdAt: true,
        cancelReason: true,
        organizer: {
          select: {
            id: true,
            name: true,
            createdAt: true,
            blockedAt: true,
            _count: {
              select: {
                organizedEvents: { where: { status: { not: 'deleted' } } },
                groupMemberships: {
                  where: { role: 'admin', status: 'active' },
                },
              },
            },
          },
        },
      },
    });
    if (!row) return null;
    const [reports, hidden, organizerHidden, history] = await Promise.all([
      this.reportQuotes('event', id),
      this.interventions('hide_event', row.status === 'hidden' ? [id] : []),
      this.prisma.event.findMany({
        where: {
          organizerUserId: row.organizer.id,
          status: 'hidden',
          id: { not: id },
        },
        select: { id: true, title: true },
        orderBy: { startsAt: 'desc' },
        take: RUNS_TAKE,
      }),
      this.history([{ targetType: 'event', targetId: id }]),
    ]);
    const reasons = new Map([[id, reports.map((report) => report.reason)]]);
    return {
      ...toDirectoryEvent(row, reasons, hidden),
      organizer: { id: row.organizer.id, name: row.organizer.name },
      address: row.address,
      createdAt: row.createdAt,
      cancelReason: row.cancelReason,
      organizerSince: row.organizer.createdAt,
      organizerEvents: row.organizer._count.organizedEvents,
      organizerGroups: row.organizer._count.groupMemberships,
      organizerHidden,
      organizerBlocked: row.organizer.blockedAt !== null,
      reports,
      history,
    };
  }

  /** The user's panel; null for no such user or a deleted account. */
  async userDetail(id: string, now: Date): Promise<AdminUserDetail | null> {
    const row = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { ...userSelect, role: true },
    });
    if (!row) return null;
    const [events, groups, refs, reports, sentReports, attention] =
      await Promise.all([
        this.prisma.event.findMany({
          where: {
            organizerUserId: id,
            status: { not: 'deleted' },
            startsAt: {
              gte: new Date(now.getTime() - RUNS_SINCE_DAYS * DAY_MS),
            },
          },
          select: { id: true, title: true, status: true, startsAt: true },
          orderBy: { startsAt: 'asc' },
          take: RUNS_TAKE,
        }),
        this.prisma.group.findMany({
          where: {
            members: { some: { userId: id, role: 'admin', status: 'active' } },
          },
          select: {
            id: true,
            name: true,
            status: true,
            _count: { select: { members: { where: { status: 'active' } } } },
          },
          orderBy: { name: 'asc' },
          take: RUNS_TAKE,
        }),
        this.openReports(),
        this.reportQuotes('user', id),
        this.prisma.report.count({ where: { reporterId: id } }),
        this.attentionByUser(),
      ]);
    const [blocked, history] = await Promise.all([
      this.interventions('block_user', row.blockedAt ? [id] : []),
      this.history([
        { targetType: 'user', targetId: id },
        ...events.map((event) => ({
          targetType: 'event' as const,
          targetId: event.id,
        })),
        ...groups.map((group) => ({
          targetType: 'group' as const,
          targetId: group.id,
        })),
      ]),
    ]);
    const openCount = (type: string, targetId: string): number =>
      refs.filter((ref) => ref.targetType === type && ref.targetId === targetId)
        .length;
    // what is reported comes first in „Co pořádá a spravuje“
    const runs = [
      ...events.map((event) => ({
        type: 'event' as const,
        id: event.id,
        title: event.title,
        members: null,
        startsAt: event.startsAt,
        status: event.status as AdminUserDetail['runs'][number]['status'],
        openReports: openCount('event', event.id),
      })),
      ...groups.map((group) => ({
        type: 'group' as const,
        id: group.id,
        title: group.name,
        members: group._count.members,
        startsAt: null,
        status: group.status,
        openReports: openCount('group', group.id),
      })),
    ].sort((a, b) => b.openReports - a.openReports);
    return {
      ...toDirectoryUser(row, attention, blocked),
      // the block's reason is in its `moderation_action`, `User.blockedReason` stays empty
      blockedReason: blocked.get(id)?.reason ?? null,
      isAdmin: row.role === 'admin',
      runs,
      reports,
      sentReports,
      history,
    };
  }

  /** Open reports by the user who answers for them: the user, an organizer, a group's admins, a rating's author. */
  private async attentionByUser(): Promise<
    Map<string, { reports: number; targets: number }>
  > {
    const refs = await this.openReports();
    const ids = (type: string): string[] =>
      refs.filter((ref) => ref.targetType === type).map((ref) => ref.targetId);
    const [events, groupAdmins, ratings, participantRatings] =
      await Promise.all([
        this.prisma.event.findMany({
          where: { id: { in: ids('event') } },
          select: { id: true, organizerUserId: true },
        }),
        this.prisma.groupMember.findMany({
          where: {
            groupId: { in: ids('group') },
            role: 'admin',
            status: 'active',
          },
          select: { groupId: true, userId: true },
        }),
        this.prisma.rating.findMany({
          where: { id: { in: ids('rating') } },
          select: { id: true, userId: true },
        }),
        this.prisma.participantRating.findMany({
          where: { id: { in: ids('participant_rating') } },
          select: { id: true, event: { select: { organizerUserId: true } } },
        }),
      ]);
    const owners = new Map<string, string[]>();
    const own = (key: string, userId: string): unknown =>
      owners.set(key, [...(owners.get(key) ?? []), userId]);
    for (const event of events) own(`event:${event.id}`, event.organizerUserId);
    for (const admin of groupAdmins)
      own(`group:${admin.groupId}`, admin.userId);
    for (const rating of ratings) own(`rating:${rating.id}`, rating.userId);
    // a participant's rating is written by the event's organizer
    for (const rating of participantRatings)
      own(`participant_rating:${rating.id}`, rating.event.organizerUserId);
    return reportsByResponsibleUser(refs, owners);
  }

  /** The intervention that holds on each target (not reverted), the latest one. */
  private async interventions(
    type: 'hide_event' | 'block_user',
    targetIds: string[],
  ): Promise<Map<string, InterventionWithReason>> {
    if (targetIds.length === 0) return new Map();
    const actions = await this.prisma.moderationAction.findMany({
      where: { type, targetId: { in: targetIds }, revertedAt: null },
      select: { targetId: true, createdAt: true, reason: true, admin: person },
      orderBy: { createdAt: 'desc' },
    });
    const latest = new Map<string, InterventionWithReason>();
    for (const action of actions)
      if (!latest.has(action.targetId))
        latest.set(action.targetId, {
          at: action.createdAt,
          by: action.admin,
          reason: action.reason,
        });
    return latest;
  }

  private async reportQuotes(
    targetType: 'event' | 'user',
    targetId: string,
  ): Promise<ReportQuote[]> {
    const reports = await this.prisma.report.findMany({
      where: { status: 'open', targetType, targetId },
      select: {
        reason: true,
        comment: true,
        createdAt: true,
        reporter: person,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return reports.map((report) => ({
      reason: report.reason,
      note: report.comment,
      createdAt: report.createdAt,
      reporter: report.reporter,
    }));
  }

  /** Interventions on these targets, newest first, with what they were about. */
  private async history(
    targets: { targetType: 'event' | 'user' | 'group'; targetId: string }[],
  ): Promise<HistoryEntry[]> {
    const actions = await this.prisma.moderationAction.findMany({
      where: { OR: targets },
      select: {
        id: true,
        type: true,
        targetType: true,
        targetId: true,
        reason: true,
        createdAt: true,
        revertedAt: true,
        admin: person,
      },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_TAKE,
    });
    const ids = (type: string): string[] =>
      actions.filter((a) => a.targetType === type).map((a) => a.targetId);
    const [events, users, groups] = await Promise.all([
      this.prisma.event.findMany({
        where: { id: { in: ids('event') }, status: { not: 'deleted' } },
        select: { id: true, title: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: ids('user') }, deletedAt: null },
        select: { id: true, name: true },
      }),
      this.prisma.group.findMany({
        where: { id: { in: ids('group') } },
        select: { id: true, name: true },
      }),
    ]);
    const labels = new Map<string, string>([
      ...events.map((e): [string, string] => [`event:${e.id}`, e.title]),
      ...users.map((u): [string, string] => [`user:${u.id}`, u.name]),
      ...groups.map((g): [string, string] => [`group:${g.id}`, g.name]),
    ]);
    return actions.map((action) => ({
      id: action.id,
      type: action.type,
      targetType: action.targetType,
      targetId: action.targetId,
      targetLabel:
        labels.get(`${action.targetType}:${action.targetId}`) ?? null,
      reason: action.reason,
      at: action.createdAt,
      by: action.admin,
      revertedAt: action.revertedAt,
    }));
  }
}

const userSelect = {
  id: true,
  name: true,
  nickname: true,
  email: true,
  createdAt: true,
  blockedAt: true,
  _count: {
    select: {
      organizedEvents: { where: { status: { not: 'deleted' as const } } },
      groupMemberships: {
        where: { role: 'admin' as const, status: 'active' as const },
      },
    },
  },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

const groupSelect = {
  id: true,
  name: true,
  type: true,
  status: true,
  deactivatedAt: true,
  activity: { select: { name: true } },
  locality: { select: { name: true } },
  members: {
    where: { role: 'admin' as const, status: 'active' as const },
    select: { user: person },
  },
  _count: { select: { members: { where: { status: 'active' as const } } } },
} satisfies Prisma.GroupSelect;

/** The open reports' reasons per target of one type. */
const reasonsByTarget = (
  refs: (OpenReportRef & { reason: string })[],
  type: string,
): Map<string, string[]> => {
  const byTarget = new Map<string, string[]>();
  for (const ref of refs)
    if (ref.targetType === type)
      byTarget.set(ref.targetId, [
        ...(byTarget.get(ref.targetId) ?? []),
        ref.reason,
      ]);
  return byTarget;
};

const summary = (reasons: string[] | undefined): OpenReportsSummary | null =>
  reasons && reasons.length > 0
    ? { count: reasons.length, reasons: reasonCounts(reasons) }
    : null;

const toDirectoryEvent = (
  row: EventRow,
  reasons: Map<string, string[]>,
  hidden: Map<string, Intervention>,
): DirectoryEvent => ({
  id: row.id,
  title: row.title,
  activity: row.activity.name,
  startsAt: row.startsAt,
  locality: row.locality.name,
  approvedCount: row._count.participations + row.offAppCount,
  maxParticipants: row.maxParticipants,
  // the directory never lists a deleted one
  status: row.status as DirectoryEvent['status'],
  cancelledAt: row.cancelledAt,
  organizer: row.organizer,
  group: row.group,
  openReports: summary(reasons.get(row.id)),
  hidden: withoutReason(hidden.get(row.id)),
});

/** When and who; the reason stays for the panel that shows it. */
const withoutReason = (
  intervention: Intervention | undefined,
): Intervention | null =>
  intervention ? { at: intervention.at, by: intervention.by } : null;

const toDirectoryUser = (
  row: UserRow,
  attention: Map<string, { reports: number; targets: number }>,
  blocked: Map<string, Intervention>,
): DirectoryUser => ({
  id: row.id,
  name: row.name,
  nickname: row.nickname,
  email: row.email,
  createdAt: row.createdAt,
  organizedEvents: row._count.organizedEvents,
  adminGroups: row._count.groupMemberships,
  attention: attention.get(row.id) ?? null,
  blocked: row.blockedAt
    ? (withoutReason(blocked.get(row.id)) ?? { at: row.blockedAt, by: null })
    : null,
});
