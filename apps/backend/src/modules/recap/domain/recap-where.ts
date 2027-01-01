import type { Prisma } from '@/generated/prisma/client';
import { eventOverWhere } from '@/modules/event/domain/event-over';
import { NO_NEW_REQUEST_STATUSES } from '@/modules/event/domain/participation';
import { notBlockedInGroupWhere } from '@/modules/event/repositories/blocked-group-where';
import { boxAround, type LatLng } from '@/shared/geo/distance';
import type { RecapPeriod } from './recap-period';

/** „V okolí“: the same 25 km the promotion counts as near. */
export const RECAP_RADIUS_KM = 25;

const inPeriod = (
  { from, to }: Pick<RecapPeriod, 'from' | 'to'>,
  now: Date,
): Prisma.EventWhereInput => ({
  status: 'published',
  startsAt: { gte: from, lt: to },
  // one that started on the last evening may still go on
  ...eventOverWhere(now),
});

/** Events I had an approved place at; cancelled and hidden ones never count. */
export const attendedWhere = (
  userId: string,
  period: Pick<RecapPeriod, 'from' | 'to'>,
  now: Date,
): Prisma.EventWhereInput => ({
  ...inPeriod(period, now),
  participations: { some: { userId, status: 'approved' } },
});

export const organizedWhere = (
  userId: string,
  period: Pick<RecapPeriod, 'from' | 'to'>,
  now: Date,
): Prisma.EventWhereInput => ({
  ...inPeriod(period, now),
  organizerUserId: userId,
});

/**
 * „Tohle ti uteklo“: public events near my home I would like and wasn't at. Only what
 * /akce › Proběhlé shows me anyway: never a members-only or a link-only one, nor one of a
 * group that blocked me.
 */
export const missedWhere = (
  userId: string,
  activityIds: string[],
  home: LatLng,
  period: Pick<RecapPeriod, 'from' | 'to'>,
  now: Date,
): Prisma.EventWhereInput => {
  const box = boxAround(home, RECAP_RADIUS_KM);
  return {
    ...inPeriod(period, now),
    visibility: 'public',
    // nothing liked yet: anything near is a tip
    ...(activityIds.length > 0 && { activityId: { in: activityIds } }),
    organizerUserId: { not: userId },
    // Never call a rejected request or removal a missed opportunity.
    participations: {
      none: { userId, status: { in: NO_NEW_REQUEST_STATUSES } },
    },
    lat: { gte: box.south, lte: box.north },
    lng: { gte: box.west, lte: box.east },
    AND: [notBlockedInGroupWhere(userId)],
  };
};
