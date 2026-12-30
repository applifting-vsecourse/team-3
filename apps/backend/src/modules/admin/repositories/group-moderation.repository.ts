import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import type {
  GroupModerationDecision,
  ModeratedGroupStatus,
} from '@/modules/admin/domain/group-moderation';
import {
  blockHolds,
  lockUsers,
  restoreUnlessHeld,
} from '@/modules/admin/repositories/event-holds';
import { closeOpenReports } from '@/modules/admin/repositories/report-resolution';
import { lockEvents } from '@/modules/event/repositories/lock-events';
import { Injectable } from '@nestjs/common';

type Decide = (status: ModeratedGroupStatus) => GroupModerationDecision;
type DecideUnhide = (
  status: ModeratedGroupStatus,
  hasAdmin: boolean,
) => GroupModerationDecision;

/** Who hears of the deactivation, and how many upcoming events it hid. */
export type HiddenGroup = {
  name: string;
  /** The group's active admins, by e-mail (not blocked, not deleted). */
  adminEmails: string[];
  upcomingCount: number;
};

/**
 * The superadmin deactivates a group and restores it (#71, decided 7. 12.), each in one
 * transaction under a row lock on the group, as an admin's own deactivation. Null when there
 * is no such group.
 */
@Injectable()
export class GroupModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Deactivates the group (`hidden`), writes `hide_group` and resolves the open reports of the
   * group and of the events it hides. Its upcoming published events are hidden quietly, each
   * with its `hide_event` under the group's, so restoring the group brings them back – as
   * „Jen deaktivovat“ of a block. Waiting requests stay: they wait again once it is back.
   */
  async hideGroup(
    groupId: string,
    adminId: string,
    reason: string,
    now: Date,
    decide: Decide,
  ): Promise<{
    decision: GroupModerationDecision;
    hidden: HiddenGroup | null;
  } | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${groupId} FOR UPDATE`;
      const group = await tx.group.findUnique({
        where: { id: groupId },
        select: { status: true, name: true },
      });
      if (!group) return null;
      const decision = decide(group.status);
      if (!decision.ok) return { decision, hidden: null };
      await tx.group.update({
        where: { id: groupId },
        data: { status: 'hidden', deactivatedAt: now },
      });
      const upcoming = await tx.event.findMany({
        where: { groupId, status: 'published', startsAt: { gt: now } },
        select: { id: true },
      });
      const upcomingIds = upcoming.map(({ id }) => id);
      await lockEvents(tx, upcomingIds);
      // one its organizer cancelled before the lock isn't hidden, nor written as such
      const events = await tx.event.updateManyAndReturn({
        where: { id: { in: upcomingIds }, status: 'published' },
        data: { status: 'hidden' },
        select: { id: true },
      });
      const eventIds = events.map(({ id }) => id);
      const reportCount = await closeOpenReports(
        tx,
        [
          { targetType: 'group', targetId: groupId },
          ...eventIds.map((id) => ({
            targetType: 'event' as const,
            targetId: id,
          })),
        ],
        'resolved',
        adminId,
        now,
        reason,
      );
      const action = await tx.moderationAction.create({
        data: {
          type: 'hide_group',
          targetType: 'group',
          targetId: groupId,
          reason,
          adminId,
          reportCount,
        },
        select: { id: true },
      });
      if (eventIds.length > 0) {
        await tx.moderationAction.createMany({
          data: eventIds.map((id) => ({
            type: 'hide_event' as const,
            targetType: 'event' as const,
            targetId: id,
            reason,
            adminId,
            parentId: action.id,
          })),
        });
      }
      return {
        decision,
        hidden: {
          name: group.name,
          adminEmails: await adminEmails(tx, groupId),
          upcomingCount: eventIds.length,
        },
      };
    });
  }

  /**
   * Activates the group again, marks its deactivation as reverted and publishes the events it
   * hid, those still hidden by it: one cancelled meanwhile stays so. None was restored by hand:
   * restoring an event of a deactivated group is refused (`EVENT_GROUP_HIDDEN`, review #706).
   * One whose organizer is blocked meanwhile stays hidden and comes back with the unblocking
   * (QA-A025, review #706): its `hide_event` moves under the block.
   */
  async unhideGroup(
    groupId: string,
    adminId: string,
    now: Date,
    decide: DecideUnhide,
  ): Promise<GroupModerationDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${groupId} FOR UPDATE`;
      const group = await tx.group.findUnique({
        where: { id: groupId },
        select: { status: true },
      });
      if (!group) return null;
      // a deleted account's memberships are gone (#64); a blocked admin still runs it once
      // unblocked, as an active group's
      const admins = await tx.groupMember.count({
        where: { groupId, role: 'admin', status: 'active' },
      });
      const decision = decide(group.status, admins > 0);
      if (!decision.ok) return decision;
      await tx.group.update({
        where: { id: groupId },
        data: { status: 'active', deactivatedAt: null },
      });
      const actions = await tx.moderationAction.findMany({
        where: {
          type: 'hide_group',
          targetType: 'group',
          targetId: groupId,
          revertedAt: null,
        },
        select: { id: true },
      });
      const actionIds = actions.map(({ id }) => id);
      await tx.moderationAction.updateMany({
        where: { id: { in: actionIds } },
        data: { revertedAt: now, revertedById: adminId },
      });
      const hiddenEvents = await tx.moderationAction.findMany({
        where: {
          parentId: { in: actionIds },
          type: 'hide_event',
          revertedAt: null,
        },
        select: { id: true, targetId: true },
      });
      if (hiddenEvents.length > 0) {
        const events = await tx.event.findMany({
          where: { id: { in: hiddenEvents.map(({ targetId }) => targetId) } },
          select: { id: true, organizerUserId: true },
        });
        // the organizers after the group, as unblocking takes them: a block that holds is read
        // as it is, not as it was (review #706)
        await lockUsers(
          tx,
          events.map(({ organizerUserId }) => organizerUserId),
        );
        await restoreUnlessHeld(
          tx,
          hiddenEvents,
          await blockHolds(tx, events),
          adminId,
          now,
        );
      }
      return decision;
    });
  }
}

const adminEmails = async (
  tx: Prisma.TransactionClient,
  groupId: string,
): Promise<string[]> => {
  const admins = await tx.groupMember.findMany({
    where: {
      groupId,
      role: 'admin',
      status: 'active',
      user: { blockedAt: null, deletedAt: null },
    },
    select: { user: { select: { email: true } } },
  });
  return admins.map(({ user }) => user.email);
};
