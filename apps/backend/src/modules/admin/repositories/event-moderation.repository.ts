import { PrismaService } from '@/core/prisma/prisma.service';
import {
  ModeratedGroupStatus,
  ModeratedStatus,
  ModerationDecision,
} from '@/modules/admin/domain/event-moderation';
import { closeOpenReports } from '@/modules/admin/repositories/report-resolution';
import { Injectable } from '@nestjs/common';

type Decide = (status: ModeratedStatus) => ModerationDecision;
type DecideUnhide = (
  status: ModeratedStatus,
  groupStatus: ModeratedGroupStatus,
) => ModerationDecision;

/**
 * The superadmin's interventions on an event (#308, B-063). Each runs under a
 * row lock on the event, like joining or changing it: a join that waits for
 * the lock then reads the new status. Null when there is no such event (or
 * it is deleted).
 */
@Injectable()
export class EventModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Deactivates the event, writes `hide_event` to the history and resolves the event's open
   * reports (#71): the decision answers all of them, wherever it was made.
   */
  async hideEvent(
    eventId: string,
    adminId: string,
    reason: string,
    now: Date,
    decide: Decide,
  ): Promise<ModerationDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = await tx.event.findUnique({
        where: { id: eventId },
        select: { status: true },
      });
      if (!event || event.status === 'deleted') return null;
      const decision = decide(event.status);
      if (!decision.ok) return decision;
      await tx.event.update({
        where: { id: eventId },
        data: { status: 'hidden' },
      });
      const reportCount = await closeOpenReports(
        tx,
        [{ targetType: 'event', targetId: eventId }],
        'resolved',
        adminId,
        now,
        reason,
      );
      await tx.moderationAction.create({
        data: {
          type: 'hide_event',
          targetType: 'event',
          targetId: eventId,
          reason,
          adminId,
          reportCount,
        },
      });
      return decision;
    });
  }

  /**
   * Publishes the event again and marks its deactivation as reverted, by
   * whom and when. The history keeps the row (B-063: every intervention can
   * be reverted, and the history shows it). The event's group is locked
   * first, in the order deactivating the group takes them, so the group can't
   * be deactivated between reading its status and publishing (review #706).
   */
  async unhideEvent(
    eventId: string,
    adminId: string,
    now: Date,
    decide: DecideUnhide,
  ): Promise<ModerationDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.event.findUnique({
        where: { id: eventId },
        select: { groupId: true },
      });
      if (!target) return null;
      if (target.groupId) {
        await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${target.groupId} FOR SHARE`;
      }
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${eventId} FOR UPDATE`;
      const event = await tx.event.findUnique({
        where: { id: eventId },
        select: { status: true, group: { select: { status: true } } },
      });
      if (!event || event.status === 'deleted') return null;
      const decision = decide(event.status, event.group?.status ?? null);
      if (!decision.ok) return decision;
      await tx.event.update({
        where: { id: eventId },
        data: { status: 'published' },
      });
      await tx.moderationAction.updateMany({
        where: {
          type: 'hide_event',
          targetType: 'event',
          targetId: eventId,
          revertedAt: null,
        },
        data: { revertedAt: now, revertedById: adminId },
      });
      return decision;
    });
  }
}
