import type { ReportTargetType } from '@/modules/report/domain/report';

/** The queue's chips (#71, Figma S-01d): Otevřená, Vyřízená, Zamítnutá. */
export const QUEUE_STATUSES = ['open', 'resolved', 'rejected'] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

/** Vše, Akce, Skupiny, Uživatelé, Hodnocení: a rating is either table of ratings. */
export const QUEUE_TYPES = ['all', 'event', 'group', 'user', 'rating'] as const;
export type QueueType = (typeof QUEUE_TYPES)[number];

/** „Nejstarší první“, the newest first, the most reported first. */
export const QUEUE_SORTS = ['oldest', 'newest', 'most'] as const;
export type QueueSort = (typeof QUEUE_SORTS)[number];

export const QUEUE_PAGE_SIZE = 20;

const TYPES: Record<Exclude<QueueType, 'all'>, ReportTargetType[]> = {
  event: ['event'],
  group: ['group'],
  user: ['user'],
  rating: ['rating', 'participant_rating'],
};

/** Which reports a chip pair shows, as a Prisma `where` on `report`. */
export const queueWhere = (
  status: QueueStatus,
  type: QueueType,
): { status: QueueStatus; targetType?: { in: ReportTargetType[] } } =>
  type === 'all' ? { status } : { status, targetType: { in: TYPES[type] } };

/**
 * The order of the targets, as a Prisma `groupBy` `orderBy`: the longest waiting first, the
 * latest report first, or the most reports first; ties by the target, so pages never repeat one.
 */
export const queueOrder = (
  sort: QueueSort,
): (
  | { _min: { createdAt: 'asc' } }
  | { _max: { createdAt: 'desc' } }
  | { _count: { id: 'desc' } }
  | { targetType: 'asc' }
  | { targetId: 'asc' }
)[] => {
  const tie = [{ targetType: 'asc' as const }, { targetId: 'asc' as const }];
  if (sort === 'newest') return [{ _max: { createdAt: 'desc' } }, ...tie];
  if (sort === 'most')
    return [{ _count: { id: 'desc' } }, { _min: { createdAt: 'asc' } }, ...tie];
  return [{ _min: { createdAt: 'asc' } }, ...tie];
};
