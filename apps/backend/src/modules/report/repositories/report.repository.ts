import { PrismaService } from '@/core/prisma/prisma.service';
import {
  NewReport,
  ReportDecision,
  ReportState,
  ReportTargetType,
} from '@/modules/report/domain/report';
import { Injectable } from '@nestjs/common';

type Decide = (
  targetType: ReportTargetType,
  state: ReportState,
) => ReportDecision;

// a deactivated or deleted event is 404 to everyone but the superadmin (#308)
const REPORTABLE_EVENT_STATUSES = ['published', 'cancelled'] as const;

/**
 * Reports of events and users (#542). One transaction under a row lock on the reporter: two
 * clicks at once can't both find no open report and write two.
 */
@Injectable()
export class ReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Null when there is no such target the reporter could have seen. */
  async create(
    reporterId: string,
    report: NewReport,
    decide: Decide,
  ): Promise<ReportDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "user" WHERE "id" = ${reporterId} FOR UPDATE`;
      let isOwnTarget: boolean;
      if (report.targetType === 'event') {
        const event = await tx.event.findFirst({
          where: {
            id: report.targetId,
            status: { in: [...REPORTABLE_EVENT_STATUSES] },
          },
          select: { organizerUserId: true, visibility: true, groupId: true },
        });
        if (!event) return null;
        isOwnTarget = event.organizerUserId === reporterId;
        // a members-only event outside the group is the same 404 as an unknown one: the
        // reporter can't see what to report, and the answer mustn't confirm the id
        if (event.visibility === 'members' && !isOwnTarget) {
          const member = event.groupId
            ? await tx.groupMember.findUnique({
                where: {
                  groupId_userId: {
                    groupId: event.groupId,
                    userId: reporterId,
                  },
                },
                select: { status: true },
              })
            : null;
          if (member?.status !== 'active') return null;
        }
      } else {
        // a blocked or deleted account has no public profile (404)
        const user = await tx.user.findFirst({
          where: { id: report.targetId, deletedAt: null, blockedAt: null },
          select: { id: true },
        });
        if (!user) return null;
        isOwnTarget = user.id === reporterId;
      }
      const open = await tx.report.findFirst({
        where: {
          reporterId,
          targetType: report.targetType,
          targetId: report.targetId,
          status: 'open',
        },
        select: { id: true },
      });
      const decision = decide(report.targetType, {
        isOwnTarget,
        hasOpenReport: open !== null,
      });
      if (decision.ok && decision.outcome === 'created') {
        await tx.report.create({
          data: {
            reporterId,
            targetType: report.targetType,
            targetId: report.targetId,
            reason: report.reason,
            comment: report.note,
          },
        });
      }
      return decision;
    });
  }
}
