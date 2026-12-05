import { PrismaService } from '@/core/prisma/prisma.service';
import {
  toRatingSnapshot,
  type RatingSnapshot,
  type ReportOutcome,
  type ReportTargetType,
} from '@/modules/report/domain/report';
import { Injectable } from '@nestjs/common';

/**
 * Someone the queue names (#67): a link to the profile, unless the account is blocked or
 * deleted and the profile is „nenalezeno“ (review #545).
 */
export type QueuePerson = { id: string; name: string; isGone: boolean };

/**
 * A reported rating as the superadmin needs it to decide (#67): the text itself, who wrote it and
 * about whom, at which event. The text is the current one: the author may still change it within
 * the rating window (B-060); what was reported is `OpenReport.reported`.
 */
export type ReportedRating = {
  /** The participant's stars (participant_rating) or the event's stars (rating). */
  stars: number;
  /** rating: the stars for the organizer; null for a participant_rating. */
  organizerStars: number | null;
  comment: string | null;
  author: QueuePerson;
  /** participant_rating: the rated participant; else null. */
  participant: QueuePerson | null;
  /**
   * participant_rating at a public event (review #605): the participant's public profile shows
   * it, so the queue links there; otherwise only the event is a link. False for a `rating`.
   */
  isOnPublicProfile: boolean;
  event: { id: string; title: string };
};

/**
 * What became of the target: `blocked` user (no profile to open), `deactivated` event or group
 * (the superadmin still opens it and can put it back). A target that is gone has no label.
 */
export type ReportTargetState = 'active' | 'blocked' | 'deactivated';

/** An open report as the superadmin sees it (#542, #67): the reporter is here and nowhere else. */
export type OpenReport = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  /**
   * The event's title, the user's or the group's name, a rating's event title; null once it is
   * gone: deleted, a deleted account (review #545), a rating the superadmin deleted.
   */
  targetLabel: string | null;
  targetState: ReportTargetState;
  /** A reported rating with its text (#67); null for the other targets and a gone rating. */
  rating: ReportedRating | null;
  /**
   * The rating as it was when reported (#67), also once it is gone; null for the other targets,
   * reports from before it was kept and after its author deleted their account.
   */
  reported: RatingSnapshot | null;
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

export type ResolveOutcome = 'resolved' | 'not-open' | 'no-action';

const QUEUE_TAKE = 100;

const personSelect = {
  id: true,
  name: true,
  deletedAt: true,
  blockedAt: true,
} as const;

type PersonRow = {
  id: string;
  name: string;
  deletedAt: Date | null;
  blockedAt: Date | null;
};

const toPerson = (row: PersonRow): QueuePerson => ({
  id: row.id,
  name: row.name,
  isGone: row.deletedAt !== null || row.blockedAt !== null,
});

type Target = Pick<OpenReport, 'targetLabel' | 'targetState' | 'rating'>;

const GONE: Target = { targetLabel: null, targetState: 'active', rating: null };

/** The superadmin's queue of reports (#542, #67): the open ones, and marking one resolved. */
@Injectable()
export class ReportModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Open reports of every target, oldest first: a queue, the longest waiting on top. At most
   * `QUEUE_TAKE` of them, with the count of all.
   */
  async listOpen(): Promise<OpenReportsQueue> {
    const where = { status: 'open' as const };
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
          targetSnapshot: true,
          createdAt: true,
          reporter: { select: { id: true, name: true } },
        },
      }),
      this.prisma.report.count({ where }),
    ]);
    const targets = await this.targets(reports);
    const queue = reports.map((report) => ({
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      ...(targets.get(`${report.targetType}:${report.targetId}`) ?? GONE),
      reported: toRatingSnapshot(report.targetSnapshot),
      reason: report.reason,
      note: report.comment,
      createdAt: report.createdAt,
      reporter: report.reporter,
    }));
    return { reports: queue, openCount };
  }

  /** What each reported target is now, by `type:id`; a target that is gone isn't there. */
  private async targets(
    reports: { targetType: ReportTargetType; targetId: string }[],
  ): Promise<Map<string, Target>> {
    const ids = (type: ReportTargetType): string[] => [
      ...new Set(
        reports.filter((r) => r.targetType === type).map((r) => r.targetId),
      ),
    ];
    const [events, users, groups, ratings, participantRatings] =
      await Promise.all([
        // a deleted event is gone: its detail is 404 to the superadmin too and it can't be
        // put back, so the queue says „už neexistuje“ with no link (review #605)
        this.prisma.event.findMany({
          where: { id: { in: ids('event') }, status: { not: 'deleted' } },
          select: { id: true, title: true, status: true },
        }),
        this.prisma.user.findMany({
          where: { id: { in: ids('user') } },
          select: personSelect,
        }),
        this.prisma.group.findMany({
          where: { id: { in: ids('group') } },
          select: { id: true, name: true, status: true },
        }),
        this.prisma.rating.findMany({
          where: { id: { in: ids('rating') }, deletedAt: null },
          select: {
            id: true,
            eventStars: true,
            organizerStars: true,
            comment: true,
            user: { select: personSelect },
            event: { select: { id: true, title: true } },
          },
        }),
        this.prisma.participantRating.findMany({
          where: { id: { in: ids('participant_rating') }, deletedAt: null },
          select: {
            id: true,
            stars: true,
            comment: true,
            event: {
              select: {
                id: true,
                title: true,
                visibility: true,
                organizer: { select: personSelect },
              },
            },
            participation: { select: { user: { select: personSelect } } },
          },
        }),
      ]);
    const entries: [string, Target][] = [
      ...events.map((event): [string, Target] => [
        `event:${event.id}`,
        {
          targetLabel: event.title,
          // a deactivated event's detail is open to the superadmin, with „Obnovit“
          targetState: event.status === 'hidden' ? 'deactivated' : 'active',
          rating: null,
        },
      ]),
      // a deleted account stays as „Smazaný uživatel“: the queue says it is gone (review #545)
      ...users
        .filter((user) => user.deletedAt === null)
        .map((user): [string, Target] => [
          `user:${user.id}`,
          {
            targetLabel: user.name,
            targetState: user.blockedAt === null ? 'active' : 'blocked',
            rating: null,
          },
        ]),
      ...groups.map((group): [string, Target] => [
        `group:${group.id}`,
        {
          targetLabel: group.name,
          targetState: group.status === 'active' ? 'active' : 'deactivated',
          rating: null,
        },
      ]),
      ...ratings.map((rating): [string, Target] => [
        `rating:${rating.id}`,
        {
          targetLabel: rating.event.title,
          targetState: 'active',
          rating: {
            stars: rating.eventStars,
            organizerStars: rating.organizerStars,
            comment: rating.comment,
            author: toPerson(rating.user),
            participant: null,
            isOnPublicProfile: false,
            event: rating.event,
          },
        },
      ]),
      ...participantRatings.map((rating): [string, Target] => [
        `participant_rating:${rating.id}`,
        {
          targetLabel: rating.event.title,
          targetState: 'active',
          rating: {
            stars: rating.stars,
            organizerStars: null,
            comment: rating.comment,
            author: toPerson(rating.event.organizer),
            participant: toPerson(rating.participation.user),
            isOnPublicProfile: rating.event.visibility === 'public',
            event: { id: rating.event.id, title: rating.event.title },
          },
        },
      ]),
    ];
    return new Map(entries);
  }

  /** Marks the report resolved, by whom and when. Null when there is no such report. */
  /**
   * Closes the report (#596): `action_taken` → `resolved`, `dismissed` → `rejected`, with who,
   * when and the note. An action is only recorded once there is one to see: the target is
   * deactivated or blocked, or gone (a deleted event or rating).
   */
  async resolve(
    reportId: string,
    adminId: string,
    input: { outcome: ReportOutcome; note: string },
    now: Date,
  ): Promise<ResolveOutcome | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "report" WHERE "id" = ${reportId} FOR UPDATE`;
      const report = await tx.report.findUnique({
        where: { id: reportId },
        select: { status: true, targetType: true, targetId: true },
      });
      if (!report) return null;
      if (report.status !== 'open') return 'not-open';
      if (input.outcome === 'action_taken') {
        const target = (await this.targets([report])).get(
          `${report.targetType}:${report.targetId}`,
        );
        if (target?.targetState === 'active') return 'no-action';
      }
      await tx.report.update({
        where: { id: reportId },
        data: {
          status: input.outcome === 'action_taken' ? 'resolved' : 'rejected',
          resolvedAt: now,
          resolvedById: adminId,
          resolutionNote: input.note,
        },
      });
      return 'resolved';
    });
  }
}
