import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import {
  countsByCity,
  daysAgo,
  resolutionStats,
  startOfPragueWeek,
  STATS_WEEKS,
  topByCount,
  weeklyCounts,
} from '@/modules/admin/domain/admin-stats';
import { Injectable } from '@nestjs/common';

type Counted = { name: string; count: number };

/** „Statistiky“ without the last intervention, which the history reads (Figma S-03). */
export type AdminStatsCounts = {
  openReports: { count: number; targets: number; oldestAt: Date | null };
  eventsThisWeek: { count: number; lastWeek: number };
  newEvents: { count: number; organizers: number; groups: number };
  newUsers: { count: number; total: number; blocked: number };
  /** Reports closed in the last 30 days: average hours to the decision, within 2 days. */
  resolution: {
    averageHours: number | null;
    total: number;
    withinGoal: number;
  };
  weekly: { weekStart: Date; count: number }[];
  activities: Counted[];
  places: Counted[];
  decisions: {
    total: number;
    deactivations: number;
    blocks: number;
    dismissals: number;
    deletedRatings: number;
    reverted: number;
  };
};

/**
 * What „Statistiky“ count (#353, Figma S-03). „Akce“ are events that weren't deleted; „tento
 * týden“ is Monday to Sunday in Prague, „za 7 / 30 dní“ the last 7 / 30 × 24 h. „Jak se
 * pořádá“ is about the events created in the period, published or not, as the organizers'
 * activity; „Akce tento týden“ only those still on offer (published).
 */
@Injectable()
export class AdminStatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async counts(now: Date): Promise<AdminStatsCounts> {
    const week = startOfPragueWeek(now);
    const nextWeek = startOfPragueWeek(now, 1);
    const lastWeek = startOfPragueWeek(now, -1);
    const days7 = daysAgo(now, 7);
    const days30 = daysAgo(now, 30);
    const notDeleted: Prisma.EventWhereInput = { status: { not: 'deleted' } };
    const published = (gte: Date, lt: Date): Promise<number> =>
      this.prisma.event.count({
        where: { status: 'published', startsAt: { gte, lt } },
      });

    const [
      openReports,
      openTargets,
      thisWeekCount,
      lastWeekCount,
      newEvents,
      users,
      resolved,
      created,
      activities,
      localities,
      actions,
    ] = await Promise.all([
      this.prisma.report.aggregate({
        where: { status: 'open' },
        _count: { _all: true },
        _min: { createdAt: true },
      }),
      this.prisma.report.findMany({
        where: { status: 'open' },
        select: { targetType: true, targetId: true },
        distinct: ['targetType', 'targetId'],
      }),
      published(week, nextWeek),
      published(lastWeek, week),
      this.prisma.event.findMany({
        where: { ...notDeleted, createdAt: { gte: days7 } },
        select: { organizerUserId: true, groupId: true },
      }),
      Promise.all([
        this.prisma.user.count({
          where: { deletedAt: null, createdAt: { gte: days7 } },
        }),
        this.prisma.user.count({ where: { deletedAt: null } }),
        this.prisma.user.count({
          where: { deletedAt: null, blockedAt: { not: null } },
        }),
      ]),
      this.prisma.report.findMany({
        where: { status: { not: 'open' }, resolvedAt: { gte: days30 } },
        select: { createdAt: true, resolvedAt: true },
      }),
      this.prisma.event.findMany({
        where: {
          ...notDeleted,
          createdAt: { gte: startOfPragueWeek(now, -(STATS_WEEKS - 1)) },
        },
        select: { createdAt: true },
      }),
      this.prisma.event.groupBy({
        by: ['activityId'],
        where: { ...notDeleted, createdAt: { gte: days30 } },
        _count: { _all: true },
      }),
      this.prisma.event.groupBy({
        by: ['localityId'],
        where: { ...notDeleted, createdAt: { gte: days30 } },
        _count: { _all: true },
      }),
      this.prisma.moderationAction.findMany({
        // the events a block or a group's deactivation hid belong to it: no own count
        where: { parentId: null, createdAt: { gte: days30 } },
        select: { type: true, revertedAt: true },
      }),
    ]);

    const [names, places] = await Promise.all([
      this.activityNames(activities.map((row) => row.activityId)),
      this.localityTree(localities.map((row) => row.localityId)),
    ]);
    const ofType = (...types: string[]): number =>
      actions.filter((action) => types.includes(action.type)).length;
    const [newUsers, totalUsers, blockedUsers] = users;

    return {
      openReports: {
        count: openReports._count._all,
        targets: openTargets.length,
        oldestAt: openReports._min.createdAt,
      },
      eventsThisWeek: { count: thisWeekCount, lastWeek: lastWeekCount },
      newEvents: {
        count: newEvents.length,
        // a group's event counts to the group, not to its admin who created it
        organizers: new Set(
          newEvents
            .filter((event) => event.groupId === null)
            .map((event) => event.organizerUserId),
        ).size,
        groups: new Set(
          newEvents.flatMap((event) => (event.groupId ? [event.groupId] : [])),
        ).size,
      },
      newUsers: { count: newUsers, total: totalUsers, blocked: blockedUsers },
      resolution: resolutionStats(
        resolved.flatMap(({ createdAt, resolvedAt }) =>
          resolvedAt ? [{ createdAt, resolvedAt }] : [],
        ),
      ),
      weekly: weeklyCounts(
        created.map((event) => event.createdAt),
        now,
      ),
      activities: topByCount(
        activities.map((row) => ({
          name: names.get(row.activityId) ?? '–',
          count: row._count._all,
        })),
      ),
      places: countsByCity(
        localities.map((row) => ({
          localityId: row.localityId,
          count: row._count._all,
        })),
        places,
      ),
      decisions: {
        total: actions.length,
        deactivations: ofType('hide_event', 'hide_group'),
        blocks: ofType('block_user'),
        dismissals: ofType('dismiss_reports'),
        deletedRatings: ofType('delete_rating'),
        reverted: actions.filter((action) => action.revertedAt !== null).length,
      },
    };
  }

  private async activityNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.activity.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  /** The localities and their parents, so a district counts to its city. */
  private async localityTree(
    ids: string[],
  ): Promise<Map<string, { name: string; parentId: string | null }>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.locality.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        name: true,
        parentId: true,
        parent: { select: { id: true, name: true, parentId: true } },
      },
    });
    const tree = new Map<string, { name: string; parentId: string | null }>();
    for (const row of rows) {
      tree.set(row.id, { name: row.name, parentId: row.parentId });
      if (row.parent) {
        tree.set(row.parent.id, {
          name: row.parent.name,
          parentId: row.parent.parentId,
        });
      }
    }
    return tree;
  }
}
