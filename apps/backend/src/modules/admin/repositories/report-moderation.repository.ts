import { PrismaService } from '@/core/prisma/prisma.service';
import { Injectable } from '@nestjs/common';

/** An open report as the superadmin sees it (#542): the reporter is here and nowhere else. */
export type OpenReport = {
  id: string;
  targetType: 'event' | 'user';
  targetId: string;
  /** The event's title or the user's name; null once it is gone. */
  targetLabel: string | null;
  /** A user the superadmin blocked (review #545): the profile is „nenalezeno“, so no link. */
  targetBlocked: boolean;
  reason: string;
  note: string | null;
  createdAt: Date;
  reporter: { id: string; name: string };
};

/** The queue: the oldest `QUEUE_TAKE` open reports, and how many are open in all. */
export type OpenReportsQueue = {
  reports: OpenReport[];
  /** All open reports, not just the ones listed (review #545: the heading said 100 for 150). */
  openCount: number;
};

export type ResolveOutcome = 'resolved' | 'not-open';

const QUEUE_TAKE = 100;

/** The superadmin's queue of reports (#542): the open ones, and marking one resolved. */
@Injectable()
export class ReportModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Open reports of events and users, oldest first: a queue, the longest waiting on top. At most
   * `QUEUE_TAKE` of them, with the count of all.
   */
  async listOpen(): Promise<OpenReportsQueue> {
    const where = {
      status: 'open' as const,
      targetType: { in: ['event' as const, 'user' as const] },
    };
    const [reports, openCount] = await Promise.all([
      this.prisma.report.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: QUEUE_TAKE,
        select: {
          id: true,
          targetType: true,
          targetId: true,
          reason: true,
          comment: true,
          createdAt: true,
          reporter: { select: { id: true, name: true } },
        },
      }),
      this.prisma.report.count({ where }),
    ]);
    const ids = (type: 'event' | 'user'): string[] => [
      ...new Set(
        reports.filter((r) => r.targetType === type).map((r) => r.targetId),
      ),
    ];
    const [events, users] = await Promise.all([
      this.prisma.event.findMany({
        where: { id: { in: ids('event') } },
        select: { id: true, title: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: ids('user') } },
        select: { id: true, name: true, blockedAt: true },
      }),
    ]);
    const labels = new Map<string, string>([
      ...events.map((e): [string, string] => [`event:${e.id}`, e.title]),
      ...users.map((u): [string, string] => [`user:${u.id}`, u.name]),
    ]);
    const blocked = new Set(
      users.filter((u) => u.blockedAt !== null).map((u) => u.id),
    );
    const queue = reports.map((report) => ({
      id: report.id,
      targetType: report.targetType as 'event' | 'user',
      targetId: report.targetId,
      targetLabel:
        labels.get(`${report.targetType}:${report.targetId}`) ?? null,
      targetBlocked:
        report.targetType === 'user' && blocked.has(report.targetId),
      reason: report.reason,
      note: report.comment,
      createdAt: report.createdAt,
      reporter: report.reporter,
    }));
    return { reports: queue, openCount };
  }

  /** Marks the report resolved, by whom and when. Null when there is no such report. */
  async resolve(
    reportId: string,
    adminId: string,
    now: Date,
  ): Promise<ResolveOutcome | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "report" WHERE "id" = ${reportId} FOR UPDATE`;
      const report = await tx.report.findUnique({
        where: { id: reportId },
        select: { status: true },
      });
      if (!report) return null;
      if (report.status !== 'open') return 'not-open';
      await tx.report.update({
        where: { id: reportId },
        data: { status: 'resolved', resolvedAt: now, resolvedById: adminId },
      });
      return 'resolved';
    });
  }
}
