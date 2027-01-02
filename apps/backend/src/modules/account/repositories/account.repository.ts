import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import {
  anonymizedAccount,
  type AdminMembership,
} from '@/modules/account/domain/account-deletion';
import {
  exportAnnouncementSelect,
  exportEmailLogSelect,
  exportFriendRequestLogSelect,
  exportFriendshipSelect,
  exportMembershipSelect,
  exportMessageSelect,
  exportNotificationSelect,
  exportOrganizedEventSelect,
  exportParticipantRatingGivenSelect,
  exportParticipationSelect,
  exportPartnerSkipSelect,
  exportPaymentSelect,
  exportProfileSelect,
  exportPromotionSelect,
  exportRatingGivenSelect,
  exportRatingReceivedSelect,
  exportReportSelect,
  exportSavedEventSelect,
  exportToppingSelect,
  exportWaitlistSelect,
  type AccountExportRows,
} from '@/modules/account/domain/account-export';
import {
  assignFreedPlaces,
  FreedPlace,
} from '@/modules/event/repositories/assign-freed-places';
import { lockEvents } from '@/modules/event/repositories/lock-events';
import { deleteImage } from '@/shared/image/image-records';
import { compareCzech } from '@/shared/text/czech-order';
import { Injectable } from '@nestjs/common';

/** The places and requests a deleted account gives up: on events not started yet. */
const upcomingPlaces = (
  userId: string,
  now: Date,
): Prisma.ParticipationWhereInput => ({
  userId,
  status: { in: ['approved', 'pending'] },
  event: { startsAt: { gt: now } },
});

/**
 * The snapshots of the person's ratings in reports (#67): the words they wrote, kept as they were
 * reported, are theirs. Their ratings of events, and as an organizer their ratings of
 * participants (the author of a participant's rating is the event's organizer). The reports stay,
 * whoever filed them.
 */
const clearReportedRatingSnapshots = async (
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> => {
  // one after the other: a transaction's queries share its connection
  const ratings = await tx.rating.findMany({
    where: { userId },
    select: { id: true },
  });
  const participantRatings = await tx.participantRating.findMany({
    where: { event: { organizerUserId: userId } },
    select: { id: true },
  });
  const ids = (rows: { id: string }[]): string[] => rows.map(({ id }) => id);
  if (ratings.length === 0 && participantRatings.length === 0) return;
  await tx.report.updateMany({
    where: {
      targetSnapshot: { not: Prisma.DbNull },
      OR: [
        { targetType: 'rating', targetId: { in: ids(ratings) } },
        {
          targetType: 'participant_rating',
          targetId: { in: ids(participantRatings) },
        },
      ],
    },
    data: { targetSnapshot: Prisma.DbNull },
  });
};

/**
 * The account was the last active admin of these groups when the deletion looked under their
 * locks — the other admin deleted theirs or left in between (#594, BE-1). Nothing was written;
 * the service deactivates them (B-080) and tries again.
 */
export class GroupsRunAloneError extends Error {
  constructor(readonly groupIds: string[]) {
    super('Account is the last admin of a group');
  }
}

@Injectable()
export class AccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The account as the deletion needs it; null for an unknown or deleted one. */
  async findAccount(userId: string): Promise<{
    email: string;
    hasPassword: boolean;
  } | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        email: true,
        accounts: {
          where: { providerId: 'credential', password: { not: null } },
          select: { id: true },
        },
      },
    });
    return user
      ? { email: user.email, hasPassword: user.accounts.length > 0 }
      : null;
  }

  /** The person's active admin memberships, with how many admins each group has. */
  async findAdminMemberships(userId: string): Promise<AdminMembership[]> {
    const rows = await this.prisma.groupMember.findMany({
      where: { userId, role: 'admin', status: 'active' },
      select: {
        group: {
          select: {
            id: true,
            name: true,
            status: true,
            _count: {
              select: {
                members: { where: { role: 'admin', status: 'active' } },
              },
            },
          },
        },
      },
    });
    // in Czech order here: the database's collation puts „Š“ after „Z“ (QA-A274)
    return rows
      .map(({ group }) => ({
        groupId: group.id,
        groupName: group.name,
        groupStatus: group.status,
        activeAdminCount: group._count.members,
      }))
      .sort((a, b) => compareCzech(a.groupName, b.groupName));
  }

  /** Records when the person confirmed being 18; a repeat keeps the first time. */
  async confirmAge(userId: string, now: Date): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId, ageConfirmedAt: null },
      data: { ageConfirmedAt: now },
    });
  }

  /** How many events the person organizes that haven't started yet. */
  countUpcomingOrganized(userId: string, now: Date): Promise<number> {
    return this.prisma.event.count({
      where: {
        organizerUserId: userId,
        status: { in: ['published', 'hidden'] },
        startsAt: { gt: now },
      },
    });
  }

  /**
   * Everything for „Stáhnout moje data“, each list scoped to the person by
   * the session's id. Null for an unknown or deleted account.
   */
  async exportRows(userId: string): Promise<AccountExportRows | null> {
    const profile = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: exportProfileSelect,
    });
    if (!profile) return null;
    const [
      participations,
      waitlist,
      organizedEvents,
      groupMemberships,
      ratingsGiven,
      ratingsReceivedAsOrganizer,
      participantRatingsGiven,
      friendships,
      notifications,
      eventMessages,
      groupAnnouncements,
      payments,
      reports,
      partnerSkips,
      friendRequestsLogged,
      emailsSent,
      savedEvents,
      eventPromotions,
      toppings,
    ] = await Promise.all([
      this.prisma.participation.findMany({
        where: { userId },
        select: exportParticipationSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.eventWaitlist.findMany({
        where: { userId },
        select: exportWaitlistSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.event.findMany({
        where: { organizerUserId: userId },
        select: exportOrganizedEventSelect,
        orderBy: { startsAt: 'asc' },
      }),
      this.prisma.groupMember.findMany({
        where: { userId },
        select: exportMembershipSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.rating.findMany({
        where: { userId },
        select: exportRatingGivenSelect,
        orderBy: { createdAt: 'asc' },
      }),
      // as the profile shows them: not removed by the superadmin
      this.prisma.rating.findMany({
        where: { deletedAt: null, event: { organizerUserId: userId } },
        select: exportRatingReceivedSelect,
        orderBy: { createdAt: 'asc' },
      }),
      // the author of a participant's rating is the event's organizer
      this.prisma.participantRating.findMany({
        where: { event: { organizerUserId: userId } },
        select: exportParticipantRatingGivenSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.friendship.findMany({
        where: { OR: [{ requesterId: userId }, { addresseeId: userId }] },
        select: exportFriendshipSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.notification.findMany({
        where: { userId },
        select: exportNotificationSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.eventMessage.findMany({
        where: { senderId: userId },
        select: exportMessageSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.groupAnnouncement.findMany({
        where: { senderId: userId },
        select: exportAnnouncementSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.payment.findMany({
        where: { userId },
        select: exportPaymentSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.report.findMany({
        where: { reporterId: userId },
        select: exportReportSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.partnerSkip.findMany({
        where: { skipperId: userId },
        select: exportPartnerSkipSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.friendRequestLog.findMany({
        where: { requesterId: userId },
        select: exportFriendRequestLogSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.notificationLog.findMany({
        where: { userId, sentAt: { not: null } },
        select: exportEmailLogSelect,
        orderBy: { sentAt: 'asc' },
      }),
      this.prisma.savedEvent.findMany({
        where: { userId },
        select: exportSavedEventSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.eventPromotion.findMany({
        where: { userId },
        select: exportPromotionSelect,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.topping.findMany({
        where: { userId },
        select: exportToppingSelect,
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return {
      profile,
      participations,
      waitlist,
      organizedEvents,
      groupMemberships,
      ratingsGiven,
      ratingsReceivedAsOrganizer,
      participantRatingsGiven,
      friendships,
      notifications,
      eventMessages,
      groupAnnouncements,
      payments,
      reports,
      partnerSkips,
      friendRequestsLogged,
      emailsSent,
      savedEvents,
      eventPromotions,
      toppings,
    };
  }

  /**
   * Deletes the account in one transaction (B-080): gives up the places and
   * requests on events not started yet, leaves every group, ends the
   * friendships and requests, removes the Najdi parťáka traces (request log,
   * „Teď ne“ both ways), the interests, the saved events, the upozornění (own ones and the
   * others' ones about the person), the e-mail log, the
   * sessions and the sign-in accounts (so nobody can sign in, with a password
   * or Google), the person's pending verification links, and anonymizes the
   * row. Past participations, ratings, messages and payments stay, under
   * „Smazaný uživatel“. Returns the events where an approved place was given
   * up, with who got it from the waitlist, for them and the organizers to hear of it; null when the account was deleted
   * meanwhile (a second click), and then nothing is written.
   *
   * Why anonymize and not delete the row, and the rule that every new table
   * pointing at a user belongs here and in the export: docs/adr/0004-smazani-uctu.md.
   */
  async deleteAccount(userId: string, now: Date): Promise<FreedPlace[] | null> {
    return this.prisma.$transaction(async (tx) => {
      // first, under the row's lock: of two deletions at once one writes, and
      // a photo uploaded meanwhile (#64) waits, so the one read here is the last.
      // NO KEY UPDATE, not UPDATE: a plain UPDATE lock would block the foreign-key check
      // (KEY SHARE) of a row that points at the user, inserted under a group's or an event's
      // lock below, which waits for this very transaction (deadlock)
      await tx.$executeRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
      const row = await tx.user.findUnique({
        where: { id: userId },
        select: { photoImageKey: true, deletedAt: true },
      });
      if (!row || row.deletedAt) return null;
      // BE-1 (#594): of two admins deleting at once each saw the other as the one who stays.
      // Under the groups' locks (in id order, as leaving takes them) the admins are counted
      // again; a group this account would leave without any is not left to it
      // (the user's row before the groups: docs/adr/0002-zamek-skupiny.md)
      const adminOf = await tx.groupMember.findMany({
        where: {
          userId,
          role: 'admin',
          status: 'active',
          group: { status: 'active' },
        },
        select: { groupId: true },
        orderBy: { groupId: 'asc' },
      });
      if (adminOf.length > 0) {
        const groupIds = adminOf.map(({ groupId }) => groupId);
        for (const groupId of groupIds) {
          await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${groupId} FOR UPDATE`;
        }
        const admins = await tx.groupMember.groupBy({
          by: ['groupId'],
          where: { groupId: { in: groupIds }, role: 'admin', status: 'active' },
          _count: { _all: true },
        });
        const alone = admins
          .filter((row) => row._count._all <= 1)
          .map((row) => row.groupId);
        if (alone.length > 0) throw new GroupsRunAloneError(alone);
      }
      // before the events' locks: a join holds its membership and then waits for the event
      // (docs/adr/0001-zamek-akce.md)
      await tx.groupMember.deleteMany({ where: { userId } });
      // the events where the person only waits too: a place freed there at this moment
      // may just be given to them, and then it is given up below
      const held = await tx.event.findMany({
        where: {
          startsAt: { gt: now },
          OR: [
            { participations: { some: upcomingPlaces(userId, now) } },
            { waitlist: { some: { userId } } },
          ],
        },
        select: { id: true },
      });
      await lockEvents(
        tx,
        held.map(({ id }) => id),
      );
      // only with the groups' and events' locks held: it changes the unique e-mail and username,
      // and that locks the row as a plain UPDATE does (see above)
      await tx.user.updateMany({
        where: { id: userId, deletedAt: null },
        data: anonymizedAccount(userId, now),
      });
      // the profile photo (#64): the row let go of it, the image goes too
      if (row.photoImageKey) await deleteImage(tx, row.photoImageKey);
      const places = await tx.participation.findMany({
        where: { ...upcomingPlaces(userId, now), status: 'approved' },
        select: { eventId: true },
        orderBy: { eventId: 'asc' },
      });
      await tx.participation.updateMany({
        where: upcomingPlaces(userId, now),
        data: { status: 'withdrawn', updatedAt: now },
      });
      // čekací listina (#550): the row is only anonymized, so the cascade never fires
      await tx.eventWaitlist.deleteMany({ where: { userId } });
      const freed: FreedPlace[] = [];
      for (const { eventId } of places) {
        freed.push({
          eventId,
          assigned: await assignFreedPlaces(tx, eventId, now),
        });
      }
      await tx.friendship.deleteMany({
        where: { OR: [{ requesterId: userId }, { addresseeId: userId }] },
      });
      // Najdi parťáka (#84): the request limit's log and the „Teď ne“ both ways
      await tx.friendRequestLog.deleteMany({ where: { requesterId: userId } });
      await tx.partnerSkip.deleteMany({
        where: { OR: [{ skipperId: userId }, { skippedId: userId }] },
      });
      await tx.userInterest.deleteMany({ where: { userId } });
      // Uložené (#546): the row is only anonymized, so the cascade never fires
      await tx.savedEvent.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });
      // the others' upozornění about the person, which carry the name: a friend
      // request, an accepted one, a joined invitee (they lead to the profile)
      // and a request, a sign-up or a leaving at an event, a request to join
      // a group (`actorId`)
      await tx.notification.deleteMany({
        where: {
          OR: [{ targetType: 'user', targetId: userId }, { actorId: userId }],
        },
      });
      // reports of the person's ratings (#67): their words, kept as reported, go with the
      // account. The rating itself stays under „Smazaný uživatel“, as every rating does, and
      // the queue shows it as it is now
      await clearReportedRatingSnapshots(tx, userId);
      // the scheduled e-mails' log (#405), the promotion e-mails' weekly log (#104) with it:
      // senders skip a deleted account anyway
      await tx.notificationLog.deleteMany({ where: { userId } });
      // the promotions of the person's events (#104): the row is only anonymized, so the
      // cascade never fires; the upcoming events are cancelled (their promotions given back)
      // before this, the payments stay as the record of what was paid
      await tx.eventPromotion.deleteMany({ where: { userId } });
      // the toppings of the person's events (#69): the same, a usage record, not a payment
      await tx.topping.deleteMany({ where: { userId } });
      // the paid plan (#354): the person is gone, so is the plan; its payments stay
      await tx.subscription.deleteMany({ where: { userId } });
      await tx.session.deleteMany({ where: { userId } });
      await tx.account.deleteMany({ where: { userId } });
      // BetterAuth's links: a password reset's row (`reset-password:<token>`)
      // keeps exactly the user's id as its value; an e-mail verification or
      // change is a signed token with no row. An exact match, so nobody
      // else's link goes with it
      await tx.verification.deleteMany({ where: { value: userId } });
      return freed;
    });
  }
}
