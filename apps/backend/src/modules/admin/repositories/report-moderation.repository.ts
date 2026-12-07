import { PrismaService } from '@/core/prisma/prisma.service';
import { reasonCounts } from '@/modules/admin/domain/directory';
import {
  QUEUE_PAGE_SIZE,
  queueOrder,
  queueWhere,
  type QueueSort,
  type QueueStatus,
  type QueueType,
} from '@/modules/admin/domain/report-queue';
import {
  closeOpenReports,
  type ReportTarget,
} from '@/modules/admin/repositories/report-resolution';
import {
  GONE,
  loadTargets,
  targetKey,
  type Target,
} from '@/modules/admin/repositories/report-targets';
import {
  toRatingSnapshot,
  type RatingSnapshot,
  type ReportTargetType,
} from '@/modules/report/domain/report';
import { Injectable } from '@nestjs/common';

export type {
  QueuePerson,
  ReportedRating,
  ReportTargetState,
  Responsible,
  TargetContext,
} from '@/modules/admin/repositories/report-targets';

/** One report of a target as the superadmin sees it (#542, #67): the reporter is named only here. */
export type QueueReport = {
  id: string;
  reason: string;
  note: string | null;
  createdAt: Date;
  reporter: { id: string; name: string };
  /**
   * The rating as it was when reported (#67), also once it is gone; null for the other targets,
   * reports from before it was kept and after its author deleted their account.
   */
  reported: RatingSnapshot | null;
};

/** An earlier intervention on the target or its responsible person („Dřív: …“, Figma S-01d). */
export type EarlierIntervention = {
  type: string;
  at: Date;
  revertedAt: Date | null;
  /** On the person (a block), not on the target itself. */
  isOnPerson: boolean;
};

/**
 * A reported target with all its reports of the chip's status (#71, Figma S-01d): one row of the
 * queue, one decision for all of them.
 */
export type QueueTarget = Target & {
  targetType: ReportTargetType;
  targetId: string;
  count: number;
  reasons: { reason: string; count: number }[];
  /** Oldest first, like the queue. */
  reports: QueueReport[];
  /** The oldest report: how long the target waits. */
  oldestAt: Date;
  /**
   * Vyřízená and Zamítnutá: when, by whom and why (#596: the dismissal's reason or the
   * intervention's; null for those closed before it was kept); null while open.
   */
  closed: {
    at: Date;
    by: { id: string; name: string } | null;
    note: string | null;
  } | null;
  /**
   * Open reports of the responsible person's other things: their profile, events they organize,
   * groups they run („…přišlo další 1 nahlášení“).
   */
  otherOpen: number;
  earlier: EarlierIntervention | null;
};

export type ReportQueue = {
  targets: QueueTarget[];
  /** Targets of the chips, over all pages. */
  total: number;
  page: number;
  pageSize: number;
  /** Reports of each status with the type chip: „Otevřená · 9“. */
  counts: Record<QueueStatus, number>;
  /** The band: „9 otevřených nahlášení na 6 cílech · nejstarší čeká 4 dny“, of every type. */
  open: { reports: number; targets: number; oldestAt: Date | null };
};

export type QueueParams = {
  status: QueueStatus;
  type: QueueType;
  sort: QueueSort;
  page: number;
};

type TargetRef = { targetType: ReportTargetType; targetId: string };

type ClosedFields = {
  closedAt: Date | null;
  closedBy: { id: string; name: string } | null;
  closedNote: string | null;
};

type OpenGroup = TargetRef & {
  _count: { _all: number };
  _min: { createdAt: Date | null };
};

/**
 * The superadmin's queue of reports (#542, #67, #71): reported targets with their reports, and
 * dismissing them. An intervention closes them in its own transaction (`closeOpenReports`).
 */
@Injectable()
export class ReportModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listTargets(params: QueueParams): Promise<ReportQueue> {
    const where = queueWhere(params.status, params.type);
    const [pageGroups, allGroups, statusCounts, openGroups] = await Promise.all(
      [
        this.prisma.report.groupBy({
          by: ['targetType', 'targetId'],
          where,
          orderBy: queueOrder(params.sort),
          skip: (params.page - 1) * QUEUE_PAGE_SIZE,
          take: QUEUE_PAGE_SIZE,
        }),
        this.prisma.report.groupBy({ by: ['targetType', 'targetId'], where }),
        this.prisma.report.groupBy({
          by: ['status'],
          where: { targetType: where.targetType },
          _count: { _all: true },
        }),
        this.prisma.report.groupBy({
          by: ['targetType', 'targetId'],
          where: { status: 'open' },
          _count: { _all: true },
          _min: { createdAt: true },
        }),
      ],
    );
    const refs: TargetRef[] = pageGroups.map(({ targetType, targetId }) => ({
      targetType,
      targetId,
    }));
    const [targets, reports] = await Promise.all([
      loadTargets(this.prisma, refs),
      this.reportsOf(refs, params.status),
    ]);
    const rows = refs.map((ref) => {
      const key = targetKey(ref.targetType, ref.targetId);
      return {
        ref,
        target: targets.get(key) ?? GONE,
        reports: reports.get(key) ?? [],
      };
    });
    const responsibleIds = rows.flatMap(({ target }) =>
      target.responsible ? [target.responsible.id] : [],
    );
    const [othersByPerson, earlier] = await Promise.all([
      this.openTargetsOf(responsibleIds, openGroups),
      this.earlierInterventions(rows),
    ]);
    const count = (status: QueueStatus): number =>
      statusCounts.find((row) => row.status === status)?._count._all ?? 0;
    return {
      targets: rows.map(({ ref, target, reports: list }) => {
        const key = targetKey(ref.targetType, ref.targetId);
        const others = target.responsible
          ? (othersByPerson.get(target.responsible.id) ?? [])
          : [];
        return {
          ...ref,
          ...target,
          count: list.length,
          reasons: reasonCounts(list.map((report) => report.reason)),
          reports: list.map(toQueueReport),
          oldestAt: list[0]?.createdAt ?? new Date(0),
          closed: closedOf(list, params.status),
          otherOpen: others
            .filter((other) => other.key !== key)
            .reduce((sum, other) => sum + other.count, 0),
          earlier: earlier.get(key) ?? null,
        };
      }),
      total: allGroups.length,
      page: params.page,
      pageSize: QUEUE_PAGE_SIZE,
      counts: {
        open: count('open'),
        resolved: count('resolved'),
        rejected: count('rejected'),
      },
      open: openSummary(openGroups),
    };
  }

  /**
   * „Zamítnout nahlášení“ and „Zamítnout vybrané“ (#71): every open report of the targets is
   * rejected, by whom, when and why (#596). Returns how many; zero when they were all closed already.
   */
  async dismiss(
    targets: readonly ReportTarget[],
    note: string | null,
    adminId: string,
    now: Date,
  ): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      let dismissed = 0;
      for (const target of targets) {
        const reportCount = await closeOpenReports(
          tx,
          [target],
          'rejected',
          adminId,
          now,
          note,
        );
        if (reportCount === 0) continue;
        dismissed += reportCount;
        // the history's „Zamítnutí nahlášení“, one row a target (#71)
        await tx.moderationAction.create({
          data: {
            type: 'dismiss_reports',
            ...target,
            // the same reason as the reports' `resolutionNote`; empty without one
            reason: note ?? '',
            adminId,
            reportCount,
          },
        });
      }
      return dismissed;
    });
  }

  /** The page's reports of the status by target, oldest first. */
  private async reportsOf(
    refs: readonly TargetRef[],
    status: QueueStatus,
  ): Promise<Map<string, (QueueReport & ClosedFields)[]>> {
    if (refs.length === 0) return new Map();
    const rows = await this.prisma.report.findMany({
      where: {
        status,
        OR: refs.map(({ targetType, targetId }) => ({ targetType, targetId })),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        targetType: true,
        targetId: true,
        reason: true,
        comment: true,
        targetSnapshot: true,
        createdAt: true,
        resolvedAt: true,
        resolutionNote: true,
        reporter: { select: { id: true, name: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
    });
    const byTarget = new Map<string, (QueueReport & ClosedFields)[]>();
    for (const row of rows) {
      const key = targetKey(row.targetType, row.targetId);
      byTarget.set(key, [
        ...(byTarget.get(key) ?? []),
        {
          id: row.id,
          reason: row.reason,
          note: row.comment,
          createdAt: row.createdAt,
          reporter: row.reporter,
          reported: toRatingSnapshot(row.targetSnapshot),
          closedAt: row.resolvedAt,
          closedBy: row.resolvedBy,
          closedNote: row.resolutionNote,
        },
      ]);
    }
    return byTarget;
  }

  /**
   * The open targets each person answers for: their profile, the events they organize, the
   * groups they run. By person id, with each target's count of open reports.
   */
  private async openTargetsOf(
    personIds: readonly string[],
    open: readonly OpenGroup[],
  ): Promise<Map<string, { key: string; count: number }[]>> {
    const byPerson = new Map<string, { key: string; count: number }[]>();
    if (personIds.length === 0 || open.length === 0) return byPerson;
    const ids = [...new Set(personIds)];
    const openIds = (type: ReportTargetType): string[] =>
      open.filter((row) => row.targetType === type).map((row) => row.targetId);
    const [events, admins] = await Promise.all([
      this.prisma.event.findMany({
        where: { id: { in: openIds('event') }, organizerUserId: { in: ids } },
        select: { id: true, organizerUserId: true },
      }),
      this.prisma.groupMember.findMany({
        where: {
          groupId: { in: openIds('group') },
          userId: { in: ids },
          role: 'admin',
          status: 'active',
        },
        select: { groupId: true, userId: true },
      }),
    ]);
    const owners = new Map<string, string[]>();
    const own = (key: string, personId: string): void => {
      owners.set(key, [...(owners.get(key) ?? []), personId]);
    };
    for (const id of ids) own(targetKey('user', id), id);
    for (const event of events)
      own(targetKey('event', event.id), event.organizerUserId);
    for (const admin of admins)
      own(targetKey('group', admin.groupId), admin.userId);
    for (const row of open) {
      const key = targetKey(row.targetType, row.targetId);
      for (const personId of owners.get(key) ?? [])
        byPerson.set(personId, [
          ...(byPerson.get(personId) ?? []),
          { key, count: row._count._all },
        ]);
    }
    return byPerson;
  }

  /** The latest intervention on each target, else on its responsible person, by target. */
  private async earlierInterventions(
    rows: readonly { ref: TargetRef; target: Target }[],
  ): Promise<Map<string, EarlierIntervention>> {
    const result = new Map<string, EarlierIntervention>();
    if (rows.length === 0) return result;
    const people = rows.flatMap(({ target }) =>
      target.responsible ? [target.responsible.id] : [],
    );
    const actions = await this.prisma.moderationAction.findMany({
      where: {
        // a dismissal is no intervention: „Dřív: žádný zásah“ stays true
        type: { not: 'dismiss_reports' },
        OR: [
          ...rows.map(({ ref }) => ({
            targetType: ref.targetType,
            targetId: ref.targetId,
          })),
          ...(people.length > 0
            ? [{ targetType: 'user' as const, targetId: { in: people } }]
            : []),
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: {
        type: true,
        targetType: true,
        targetId: true,
        createdAt: true,
        revertedAt: true,
      },
    });
    for (const { ref, target } of rows) {
      const own = actions.find(
        (action) =>
          action.targetType === ref.targetType &&
          action.targetId === ref.targetId,
      );
      const personId =
        target.responsible?.role === 'self'
          ? undefined
          : target.responsible?.id;
      const action =
        own ??
        actions.find(
          (candidate) =>
            candidate.targetType === 'user' && candidate.targetId === personId,
        );
      if (action)
        result.set(targetKey(ref.targetType, ref.targetId), {
          type: action.type,
          at: action.createdAt,
          revertedAt: action.revertedAt,
          isOnPerson: !own,
        });
    }
    return result;
  }
}

const toQueueReport = (report: QueueReport & ClosedFields): QueueReport => ({
  id: report.id,
  reason: report.reason,
  note: report.note,
  createdAt: report.createdAt,
  reporter: report.reporter,
  reported: report.reported,
});

/** The latest closing of the target's reports: one decision closes them all at once. */
const closedOf = (
  reports: readonly ClosedFields[],
  status: QueueStatus,
): QueueTarget['closed'] => {
  if (status === 'open') return null;
  const latest = reports.reduce<ClosedFields | null>(
    (last, report) =>
      report.closedAt && (!last?.closedAt || report.closedAt > last.closedAt)
        ? report
        : last,
    null,
  );
  return latest?.closedAt
    ? { at: latest.closedAt, by: latest.closedBy, note: latest.closedNote }
    : null;
};

const openSummary = (open: readonly OpenGroup[]): ReportQueue['open'] => ({
  reports: open.reduce((sum, row) => sum + row._count._all, 0),
  targets: open.length,
  oldestAt: open.reduce<Date | null>((oldest, row) => {
    const at = row._min.createdAt;
    return at && (!oldest || at < oldest) ? at : oldest;
  }, null),
});
