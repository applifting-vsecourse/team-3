import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import {
  canRevert,
  HISTORY_EXPORT_LIMIT,
  HISTORY_PAGE_SIZE,
  historyWhere,
  type HistoryCsvRow,
  type HistoryParams,
} from '@/modules/admin/domain/moderation-history';
import type { RatingKind } from '@/modules/admin/repositories/rating-moderation.repository';
import { Injectable } from '@nestjs/common';

const person = { select: { id: true, name: true } } as const;

/** How many targets of each kind a search by name may match. */
const SEARCH_TAKE = 200;

const actionSelect = {
  id: true,
  type: true,
  targetType: true,
  targetId: true,
  reason: true,
  reasonKind: true,
  reportCount: true,
  parentId: true,
  createdAt: true,
  revertedAt: true,
  admin: person,
  revertedBy: person,
} as const satisfies Prisma.ModerationActionSelect;

type ActionRow = Prisma.ModerationActionGetPayload<{
  select: typeof actionSelect;
}>;

/** What the row says about its target, and where its link goes. */
export type HistoryTarget = {
  /** „Karel Svoboda“, „Deskovky v Mlýnku“, „Anonym 42 · k akci Lezení“; null when it's gone. */
  label: string | null;
  /** The event a rating belongs to: the row links there. */
  eventId: string | null;
};

/** The target's name and link, and whether it is still as the intervention left it. */
type TargetInfo = HistoryTarget & { isUndoable: boolean };

export type HistoryItem = {
  id: string;
  type: string;
  targetType: string;
  targetId: string;
  target: HistoryTarget;
  reason: string;
  reasonKind: string | null;
  reportCount: number;
  at: Date;
  by: { id: string; name: string };
  revertedAt: Date | null;
  revertedBy: { id: string; name: string } | null;
  canRevert: boolean;
};

export type HistoryPage = {
  items: HistoryItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type RevertableAction = {
  type: string;
  targetType: string;
  targetId: string;
  revertedAt: Date | null;
  parentId: string | null;
};

export type RestoreRatingOutcome = 'restored' | 'not-deleted';

/**
 * „Historie zásahů“ (#71, B-063): the superadmin's interventions and dismissals with their
 * targets' names, the CSV, and putting a deleted rating back. The other reverts go through
 * their own repositories (unblock, unhide).
 */
@Injectable()
export class ModerationHistoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(params: HistoryParams, now: Date): Promise<HistoryPage> {
    const where = historyWhere(params, now, await this.matching(params.q));
    const [rows, total] = await Promise.all([
      this.prisma.moderationAction.findMany({
        where,
        select: actionSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (params.page - 1) * HISTORY_PAGE_SIZE,
        take: HISTORY_PAGE_SIZE,
      }),
      this.prisma.moderationAction.count({ where }),
    ]);
    const targets = await this.targets(rows);
    return {
      items: rows.map((row) => ({
        id: row.id,
        type: row.type,
        targetType: row.targetType,
        targetId: row.targetId,
        target: {
          label:
            targets.get(`${row.targetType}:${row.targetId}`)?.label ?? null,
          eventId:
            targets.get(`${row.targetType}:${row.targetId}`)?.eventId ?? null,
        },
        reason: row.reason,
        reasonKind: row.reasonKind,
        reportCount: row.reportCount,
        at: row.createdAt,
        by: row.admin,
        revertedAt: row.revertedAt,
        revertedBy: row.revertedBy,
        // and the target is still as the intervention left it: an event cancelled since, an
        // account deleted or unblocked another way has nothing left to revert
        canRevert:
          canRevert(row) &&
          (targets.get(`${row.targetType}:${row.targetId}`)?.isUndoable ??
            false),
      })),
      total,
      page: params.page,
      pageSize: HISTORY_PAGE_SIZE,
    };
  }

  /** Everything the filters match, for the CSV, newest first. */
  async exportRows(
    params: Omit<HistoryParams, 'page'>,
    now: Date,
  ): Promise<HistoryCsvRow[]> {
    const rows = await this.prisma.moderationAction.findMany({
      where: historyWhere(params, now, await this.matching(params.q)),
      select: actionSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: HISTORY_EXPORT_LIMIT,
    });
    const targets = await this.targets(rows);
    return rows.map((row) => ({
      at: row.createdAt,
      by: row.admin.name,
      type: row.type,
      targetType: row.targetType,
      targetLabel:
        targets.get(`${row.targetType}:${row.targetId}`)?.label ?? null,
      reason: row.reason,
      reportCount: row.reportCount,
      revertedAt: row.revertedAt,
    }));
  }

  findAction(id: string): Promise<RevertableAction | null> {
    return this.prisma.moderationAction.findUnique({
      where: { id },
      select: {
        type: true,
        targetType: true,
        targetId: true,
        revertedAt: true,
        parentId: true,
      },
    });
  }

  /**
   * Puts a deleted rating back (B-063) and marks its deletion as reverted, by whom and when.
   * Under the rating's row lock, like deleting it. Null when there is no such rating.
   */
  async restoreRating(
    kind: RatingKind,
    ratingId: string,
    adminId: string,
    now: Date,
  ): Promise<RestoreRatingOutcome | null> {
    return this.prisma.$transaction(async (tx) => {
      let deletedAt: Date | null;
      if (kind === 'rating') {
        await tx.$executeRaw`SELECT 1 FROM "rating" WHERE "id" = ${ratingId} FOR UPDATE`;
        const row = await tx.rating.findUnique({
          where: { id: ratingId },
          select: { deletedAt: true },
        });
        if (!row) return null;
        deletedAt = row.deletedAt;
        if (deletedAt)
          await tx.rating.update({
            where: { id: ratingId },
            data: { deletedAt: null },
          });
      } else {
        await tx.$executeRaw`SELECT 1 FROM "participant_rating" WHERE "id" = ${ratingId} FOR UPDATE`;
        const row = await tx.participantRating.findUnique({
          where: { id: ratingId },
          select: { deletedAt: true },
        });
        if (!row) return null;
        deletedAt = row.deletedAt;
        if (deletedAt)
          await tx.participantRating.update({
            where: { id: ratingId },
            data: { deletedAt: null },
          });
      }
      if (!deletedAt) return 'not-deleted';
      await tx.moderationAction.updateMany({
        where: {
          type: 'delete_rating',
          targetType: kind,
          targetId: ratingId,
          revertedAt: null,
        },
        data: { revertedAt: now, revertedById: adminId },
      });
      return 'restored';
    });
  }

  /** The targets whose name matches the search: events, people, groups, ratings by the name shown. */
  private async matching(q: string): Promise<string[]> {
    const text = q.trim();
    if (!text) return [];
    const contains = { contains: text, mode: 'insensitive' as const };
    const [events, users, groups, ratings, participantRatings] =
      await Promise.all([
        this.prisma.event.findMany({
          where: { title: contains },
          select: { id: true },
          take: SEARCH_TAKE,
        }),
        this.prisma.user.findMany({
          where: { name: contains },
          select: { id: true },
          take: SEARCH_TAKE,
        }),
        this.prisma.group.findMany({
          where: { name: contains },
          select: { id: true },
          take: SEARCH_TAKE,
        }),
        this.prisma.rating.findMany({
          where: { user: { name: contains } },
          select: { id: true },
          take: SEARCH_TAKE,
        }),
        this.prisma.participantRating.findMany({
          where: { participation: { user: { name: contains } } },
          select: { id: true },
          take: SEARCH_TAKE,
        }),
      ]);
    return [
      ...events,
      ...users,
      ...groups,
      ...ratings,
      ...participantRatings,
    ].map(({ id }) => id);
  }

  /** The names of the rows' targets, by `type:id`. */
  private async targets(
    rows: readonly ActionRow[],
  ): Promise<Map<string, TargetInfo>> {
    const ids = (type: string): string[] => [
      ...new Set(
        rows.filter((r) => r.targetType === type).map((r) => r.targetId),
      ),
    ];
    const [events, users, groups, ratings, participantRatings] =
      await Promise.all([
        this.prisma.event.findMany({
          where: { id: { in: ids('event') } },
          select: { id: true, title: true, status: true },
        }),
        this.prisma.user.findMany({
          where: { id: { in: ids('user') }, deletedAt: null },
          select: { id: true, name: true, blockedAt: true },
        }),
        this.prisma.group.findMany({
          where: { id: { in: ids('group') } },
          select: { id: true, name: true, status: true },
        }),
        this.prisma.rating.findMany({
          where: { id: { in: ids('rating') } },
          select: {
            id: true,
            eventId: true,
            deletedAt: true,
            event: { select: { title: true } },
            user: { select: { name: true, deletedAt: true } },
          },
        }),
        this.prisma.participantRating.findMany({
          where: { id: { in: ids('participant_rating') } },
          select: {
            id: true,
            eventId: true,
            deletedAt: true,
            event: { select: { title: true } },
            participation: {
              select: { user: { select: { name: true, deletedAt: true } } },
            },
          },
        }),
      ]);
    const gone = 'Smazaný účet';
    const map = new Map<string, TargetInfo>();
    for (const e of events)
      map.set(`event:${e.id}`, {
        label: e.title,
        eventId: e.id,
        isUndoable: e.status === 'hidden',
      });
    for (const u of users)
      map.set(`user:${u.id}`, {
        label: u.name,
        eventId: null,
        isUndoable: u.blockedAt !== null,
      });
    for (const g of groups)
      map.set(`group:${g.id}`, {
        label: g.name,
        eventId: null,
        // deactivated by the superadmin (#71); an admin's own deactivation can't be undone
        isUndoable: g.status === 'hidden',
      });
    for (const r of ratings)
      map.set(`rating:${r.id}`, {
        label: `${r.user.deletedAt ? gone : r.user.name} · k akci ${r.event.title}`,
        eventId: r.eventId,
        isUndoable: r.deletedAt !== null,
      });
    for (const r of participantRatings) {
      const user = r.participation.user;
      map.set(`participant_rating:${r.id}`, {
        label: `${user.deletedAt ? gone : user.name} · k akci ${r.event.title}`,
        eventId: r.eventId,
        isUndoable: r.deletedAt !== null,
      });
    }
    return map;
  }
}
