import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import { BLOCK_CANCEL_REASON } from '@/modules/admin/domain/blocked-email';
import {
  BlockRequest,
  BlockState,
  UserModerationDecision,
} from '@/modules/admin/domain/user-moderation';
import {
  BLOCKED_ORGANIZER_REASON,
  groupHolds,
  lockGroups,
  restoreUnlessHeld,
} from '@/modules/admin/repositories/event-holds';
import { closeOpenReports } from '@/modules/admin/repositories/report-resolution';
import {
  refundEventPromotions,
  refundEventToppings,
} from '@/modules/premium/repositories/topping-refund';
import { Injectable } from '@nestjs/common';

type Decide = (state: BlockState) => UserModerationDecision;

/** The upcoming events a block ended (QA-A025, #71): cancelled, of them those with people to
 * tell (they were published), or deactivated. */
type EndedEvents = {
  cancelledEventIds: string[];
  announcedEventIds: string[];
  hiddenEventIds: string[];
};

/** A block that happened, with the upcoming events it ended. */
export type BlockResult = UserModerationDecision & Partial<EndedEvents>;

export { BLOCKED_ORGANIZER_REASON };

/**
 * Blocking and unblocking users (PO 26. 11., B-063), each in one transaction under a row
 * lock on the user, with the history (`block_user`). Null when
 * there is no such user (or the account is deleted).
 */
@Injectable()
export class UserModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Blocks the user, ends their sessions and writes `block_user` with the reason and its kind.
   * Their upcoming events go in the same transaction, each under its own lock (ADR: event lock,
   * in id order), by the dialog's choice (#71, návrh Adely): „Zrušit“ cancels the published and
   * the deactivated ones as a deleted account's are (#64; the e-mails go after the commit),
   * „Jen deaktivovat“ hides the published ones, each with its `hide_event` under the block, so
   * unblocking brings them back (QA-A025: either way nobody signs up for an organizer whose
   * profile is gone). Either both happen or neither (review #701). Resolves the open reports of
   * only what the block took down (review #698): the profile, with the block's reason, and the
   * events it cancelled or deactivated, with theirs. Groups, ratings and past events stay public,
   * so their reports stay open — a group with another admin goes on.
   */
  async blockUser(
    userId: string,
    adminId: string,
    request: BlockRequest,
    now: Date,
    decide: Decide,
  ): Promise<BlockResult | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { role: true, blockedAt: true, deletedAt: true },
      });
      if (!user || user.deletedAt) return null;
      const decision = decide({
        role: user.role,
        blockedAt: user.blockedAt,
        isSelf: userId === adminId,
      });
      if (!decision.ok) return decision;
      await tx.user.update({ where: { id: userId }, data: { blockedAt: now } });
      // signed out everywhere at once, not only refused on the next write
      await tx.session.deleteMany({ where: { userId } });
      const reportCount = await closeOpenReports(
        tx,
        [{ targetType: 'user', targetId: userId }],
        'resolved',
        adminId,
        now,
        request.reason,
      );
      const block = await tx.moderationAction.create({
        data: {
          type: 'block_user',
          targetType: 'user',
          targetId: userId,
          reason: request.reason,
          reasonKind: request.reasonKind,
          adminId,
          reportCount,
        },
        select: { id: true },
      });
      const eventReason = `${BLOCKED_ORGANIZER_REASON} ${request.reason}`;
      const ended =
        request.upcoming === 'cancel'
          ? await this.cancelUpcoming(tx, userId, now)
          : await this.deactivateUpcoming(
              tx,
              userId,
              block.id,
              eventReason,
              adminId,
              now,
            );
      await closeOpenReports(
        tx,
        [...ended.cancelledEventIds, ...ended.hiddenEventIds].map((id) => ({
          targetType: 'event' as const,
          targetId: id,
        })),
        'resolved',
        adminId,
        now,
        eventReason,
      );
      return { ...decision, ...ended };
    });
  }

  /** The organizer's upcoming events of these states, in id order: the order of their locks. */
  private upcomingEventIds(
    tx: Prisma.TransactionClient,
    userId: string,
    statuses: ('published' | 'hidden')[],
    now: Date,
  ): Promise<{ id: string; status: string }[]> {
    return tx.event.findMany({
      where: {
        organizerUserId: userId,
        status: { in: statuses },
        startsAt: { gt: now },
      },
      select: { id: true, status: true },
      orderBy: { id: 'asc' },
    });
  }

  /**
   * „Zrušit“: as `EventRepository.cancelEvent` and `cancelHiddenEvent` do it (#64), on the
   * block's transaction: the published ones also give their topping and promotion back. Their
   * people hear about it from the service, after the commit; a deactivated one had nobody to tell.
   */
  private async cancelUpcoming(
    tx: Prisma.TransactionClient,
    userId: string,
    now: Date,
  ): Promise<EndedEvents> {
    const cancelledEventIds: string[] = [];
    const announcedEventIds: string[] = [];
    for (const { id } of await this.upcomingEventIds(
      tx,
      userId,
      ['published', 'hidden'],
      now,
    )) {
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${id} FOR UPDATE`;
      // the status read again under the lock: another writer may have changed it meanwhile
      const locked = await tx.event.findUnique({
        where: { id },
        select: { status: true, startsAt: true },
      });
      if (!locked || locked.startsAt <= now) continue;
      if (locked.status !== 'published' && locked.status !== 'hidden') continue;
      await tx.event.update({
        where: { id },
        data: {
          status: 'cancelled',
          cancelReason: BLOCK_CANCEL_REASON,
          cancelledAt: now,
          ...(locked.status === 'published' ? { promotedUntil: null } : {}),
        },
      });
      if (locked.status === 'published') {
        await refundEventToppings(tx, id, now);
        await refundEventPromotions(tx, id, now);
        announcedEventIds.push(id);
      }
      cancelledEventIds.push(id);
    }
    return { cancelledEventIds, announcedEventIds, hiddenEventIds: [] };
  }

  /** „Jen deaktivovat“: the upcoming published events hidden, each under the block. */
  private async deactivateUpcoming(
    tx: Prisma.TransactionClient,
    userId: string,
    blockId: string,
    reason: string,
    adminId: string,
    now: Date,
  ): Promise<EndedEvents> {
    const hiddenEventIds: string[] = [];
    for (const { id } of await this.upcomingEventIds(
      tx,
      userId,
      ['published'],
      now,
    )) {
      await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${id} FOR UPDATE`;
      const { count } = await tx.event.updateMany({
        where: { id, status: 'published' },
        data: { status: 'hidden' },
      });
      if (count === 0) continue;
      await tx.moderationAction.create({
        data: {
          type: 'hide_event',
          targetType: 'event',
          targetId: id,
          reason,
          adminId,
          parentId: blockId,
        },
      });
      hiddenEventIds.push(id);
    }
    return { cancelledEventIds: [], announcedEventIds: [], hiddenEventIds };
  }

  /** Unblocks the user and marks the block as reverted, by whom and when. */
  async unblockUser(
    userId: string,
    adminId: string,
    now: Date,
    decide: Decide,
  ): Promise<UserModerationDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      // the groups of the events it hid before the user: restoring a group locks them in this
      // order (review #706)
      await lockGroups(tx, await this.groupsOfDeactivated(tx, userId));
      await tx.$executeRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { role: true, blockedAt: true, deletedAt: true },
      });
      if (!user || user.deletedAt) return null;
      const decision = decide({
        role: user.role,
        blockedAt: user.blockedAt,
        isSelf: userId === adminId,
      });
      if (!decision.ok) return decision;
      await tx.user.update({
        where: { id: userId },
        data: { blockedAt: null },
      });
      const blocks = await tx.moderationAction.findMany({
        where: {
          type: 'block_user',
          targetType: 'user',
          targetId: userId,
          revertedAt: null,
        },
        select: { id: true },
      });
      await tx.moderationAction.updateMany({
        where: { id: { in: blocks.map(({ id }) => id) } },
        data: { revertedAt: now, revertedById: adminId },
      });
      await this.restoreDeactivated(
        tx,
        blocks.map(({ id }) => id),
        adminId,
        now,
      );
      return decision;
    });
  }

  /** The groups of the events the user's block still keeps hidden. */
  private async groupsOfDeactivated(
    tx: Prisma.TransactionClient,
    userId: string,
  ): Promise<(string | null)[]> {
    const hidden = await tx.moderationAction.findMany({
      where: {
        type: 'hide_event',
        revertedAt: null,
        parent: { type: 'block_user', targetId: userId, revertedAt: null },
      },
      select: { targetId: true },
    });
    if (hidden.length === 0) return [];
    const events = await tx.event.findMany({
      where: { id: { in: hidden.map(({ targetId }) => targetId) } },
      select: { groupId: true },
    });
    return events.map(({ groupId }) => groupId);
  }

  /**
   * The events „Jen deaktivovat“ hid with the block come back with the unblocking (#71): those
   * still hidden by it and not restored by hand meanwhile. A cancelled one stays cancelled. One
   * whose group the superadmin deactivated meanwhile stays hidden and comes back with the group
   * (review #706): its `hide_event` moves under the group's.
   */
  private async restoreDeactivated(
    tx: Prisma.TransactionClient,
    blockIds: string[],
    adminId: string,
    now: Date,
  ): Promise<void> {
    if (blockIds.length === 0) return;
    const hidden = await tx.moderationAction.findMany({
      where: {
        parentId: { in: blockIds },
        type: 'hide_event',
        revertedAt: null,
      },
      select: { id: true, targetId: true },
    });
    if (hidden.length === 0) return;
    const events = await tx.event.findMany({
      where: { id: { in: hidden.map(({ targetId }) => targetId) } },
      select: { id: true, groupId: true },
    });
    // locked already, but for an event a group's restoring moved under the block meanwhile
    await lockGroups(
      tx,
      events.map(({ groupId }) => groupId),
    );
    await restoreUnlessHeld(
      tx,
      hidden,
      await groupHolds(tx, events),
      adminId,
      now,
    );
  }

  /**
   * „Co se stane“ of the block dialog (#71, Figma S-02b): the upcoming events they organize and
   * how many people are signed up (those a cancellation e-mails), the groups they run, and the
   * open reports a block resolves: the profile's and those of the upcoming events it takes down
   * (review #698; a group and a rating stay public). Null when there is no such user.
   */
  async blockPreview(userId: string, now: Date): Promise<BlockPreview | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true, deletedAt: true },
    });
    if (!user || user.deletedAt) return null;
    const [events, groups] = await Promise.all([
      this.prisma.event.findMany({
        where: {
          organizerUserId: userId,
          status: 'published',
          startsAt: { gt: now },
        },
        select: {
          id: true,
          _count: {
            select: {
              participations: {
                where: { status: { in: ['approved', 'pending'] } },
              },
            },
          },
        },
      }),
      this.prisma.groupMember.findMany({
        where: {
          userId,
          role: 'admin',
          status: 'active',
          group: { status: 'active' },
        },
        select: {
          group: {
            select: {
              id: true,
              name: true,
              _count: { select: { members: { where: { status: 'active' } } } },
            },
          },
        },
        orderBy: { group: { name: 'asc' } },
      }),
    ]);
    const openReports = await this.prisma.report.count({
      where: {
        status: 'open',
        OR: [
          { targetType: 'user', targetId: userId },
          ...events.map(({ id }) => ({
            targetType: 'event' as const,
            targetId: id,
          })),
        ],
      },
    });
    return {
      name: user.name,
      email: user.email,
      upcomingEvents: events.length,
      signedUp: events.reduce(
        (sum, event) => sum + event._count.participations,
        0,
      ),
      groups: groups.map(({ group }) => ({
        id: group.id,
        name: group.name,
        members: group._count.members,
      })),
      openReports,
    };
  }
}

export type BlockPreview = {
  name: string;
  /** For the blocked user's e-mail; not in the API's answer. */
  email: string;
  upcomingEvents: number;
  signedUp: number;
  groups: { id: string; name: string; members: number }[];
  openReports: number;
};
