import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import {
  NewReport,
  RatingSnapshot,
  ReportDecision,
  ReportState,
  ReportTargetType,
} from '@/modules/report/domain/report';
import { Injectable } from '@nestjs/common';

type Decide = (
  targetType: ReportTargetType,
  state: ReportState,
) => ReportDecision;

type Tx = Prisma.TransactionClient;

/**
 * What the target says about the reporter, and a rating's words as they are now (#67); null
 * when the reporter couldn't have seen it.
 */
type TargetState =
  (Omit<ReportState, 'hasOpenReport'> & { snapshot?: RatingSnapshot }) | null;

// a deactivated or deleted event is 404 to everyone but the superadmin (#308)
const REPORTABLE_EVENT_STATUSES = ['published', 'cancelled'] as const;

const hasText = (comment: string | null): boolean =>
  comment !== null && comment.trim() !== '';

/** A rating as it is when reported (#67): its stars, and its comment when it has one. */
const snapshotOf = (
  stars: number,
  organizerStars: number | null,
  comment: string | null,
): RatingSnapshot => ({
  stars,
  organizerStars,
  comment: hasText(comment) ? comment : null,
});

/**
 * Reports of events, users, groups and ratings (#542, #67). One transaction under a row lock on
 * the reporter: two clicks at once can't both find no open report and write two.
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
      const target = await this.targetState(tx, reporterId, report);
      if (!target) return null;
      const open = await tx.report.findFirst({
        where: {
          reporterId,
          targetType: report.targetType,
          targetId: report.targetId,
          status: 'open',
        },
        select: { id: true },
      });
      const { snapshot, ...state } = target;
      const decision = decide(report.targetType, {
        ...state,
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
            // a rating as it is now, read under the same lock (#67); other targets keep none
            ...(snapshot ? { targetSnapshot: snapshot } : {}),
          },
        });
      }
      return decision;
    });
  }

  private targetState(
    tx: Tx,
    reporterId: string,
    { targetType, targetId }: NewReport,
  ): Promise<TargetState> {
    switch (targetType) {
      case 'event':
        return this.eventState(tx, reporterId, targetId);
      case 'user':
        return this.userState(tx, reporterId, targetId);
      case 'group':
        return this.groupState(tx, reporterId, targetId);
      case 'rating':
        return this.ratingState(tx, reporterId, targetId);
      case 'participant_rating':
        return this.participantRatingState(tx, reporterId, targetId);
    }
  }

  /** The reporter's active membership of the group: its role, or null. */
  private async activeRole(
    tx: Tx,
    groupId: string | null,
    userId: string,
  ): Promise<'admin' | 'member' | null> {
    if (!groupId) return null;
    const member = await tx.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { status: true, role: true },
    });
    return member?.status === 'active' ? member.role : null;
  }

  private async eventState(
    tx: Tx,
    reporterId: string,
    eventId: string,
  ): Promise<TargetState> {
    const event = await tx.event.findFirst({
      where: { id: eventId, status: { in: [...REPORTABLE_EVENT_STATUSES] } },
      select: { organizerUserId: true, visibility: true, groupId: true },
    });
    if (!event) return null;
    const role = await this.activeRole(tx, event.groupId, reporterId);
    // the organizer, and a group's admin who manages it (canManageEvent): the detail hides
    // „Nahlásit akci“ from both, the API says the same (#67)
    const isOwnTarget =
      event.organizerUserId === reporterId || role === 'admin';
    // a members-only event outside the group is the same 404 as an unknown one: the
    // reporter can't see what to report, and the answer mustn't confirm the id
    if (event.visibility === 'members' && !isOwnTarget && role === null) {
      return null;
    }
    return { isOwnTarget };
  }

  private async userState(
    tx: Tx,
    reporterId: string,
    userId: string,
  ): Promise<TargetState> {
    // a blocked or deleted account has no public profile (404)
    const user = await tx.user.findFirst({
      where: { id: userId, deletedAt: null, blockedAt: null },
      select: { id: true },
    });
    if (!user) return null;
    return { isOwnTarget: user.id === reporterId };
  }

  /** Any group's page is public (A-08); a deactivated one says so and can't be reported. */
  private async groupState(
    tx: Tx,
    reporterId: string,
    groupId: string,
  ): Promise<TargetState> {
    const group = await tx.group.findUnique({
      where: { id: groupId },
      select: { status: true },
    });
    if (!group) return null;
    const role = await this.activeRole(tx, groupId, reporterId);
    return {
      isOwnTarget: role === 'admin',
      isInactive: group.status !== 'active',
    };
  }

  /**
   * A participant's rating of an event: its comment is shown to the organizer (/profil, the
   * event's management) and to the group's admins at a group's event (B-060). Anyone else
   * gets 404, as for a rating that isn't there.
   */
  private async ratingState(
    tx: Tx,
    reporterId: string,
    ratingId: string,
  ): Promise<TargetState> {
    const rating = await tx.rating.findFirst({
      where: { id: ratingId, deletedAt: null, event: { status: 'published' } },
      select: {
        userId: true,
        eventStars: true,
        organizerStars: true,
        comment: true,
        event: { select: { organizerUserId: true, groupId: true } },
      },
    });
    if (!rating) return null;
    const isOwnTarget = rating.userId === reporterId;
    const seesIt =
      isOwnTarget ||
      rating.event.organizerUserId === reporterId ||
      (await this.activeRole(tx, rating.event.groupId, reporterId)) === 'admin';
    if (!seesIt) return null;
    return {
      isOwnTarget,
      snapshot: snapshotOf(
        rating.eventStars,
        rating.organizerStars,
        rating.comment,
      ),
    };
  }

  /**
   * An organizer's rating of a participant: on the participant's public profile when the
   * event is public (B-013), and on their own /profil whatever the event. Not on a blocked or
   * deleted account's profile, which is 404 (#542).
   */
  private async participantRatingState(
    tx: Tx,
    reporterId: string,
    ratingId: string,
  ): Promise<TargetState> {
    const rating = await tx.participantRating.findFirst({
      where: { id: ratingId, deletedAt: null, event: { status: 'published' } },
      select: {
        participantId: true,
        stars: true,
        comment: true,
        event: { select: { organizerUserId: true, visibility: true } },
        participation: {
          select: { user: { select: { deletedAt: true, blockedAt: true } } },
        },
      },
    });
    if (!rating) return null;
    const isOwnTarget = rating.event.organizerUserId === reporterId;
    const isAboutReporter = rating.participantId === reporterId;
    const participant = rating.participation.user;
    const isOnPublicProfile =
      rating.event.visibility === 'public' &&
      participant.deletedAt === null &&
      participant.blockedAt === null;
    if (!isOwnTarget && !isAboutReporter && !isOnPublicProfile) return null;
    return {
      isOwnTarget,
      snapshot: snapshotOf(rating.stars, null, rating.comment),
    };
  }
}
