import type { Prisma } from '@/generated/prisma/client';

/**
 * „Akce a lidé“ in the superadmin's Správa (#353, Adela's design approved by the PO): every
 * event, group and user, the deactivated and the blocked too, to find, open and decide. The
 * pure parts: what a filter means and how a page is cut from lists in a fixed order.
 */

export const DIRECTORY_PAGE_SIZE = 20;

export const EVENT_FILTERS = [
  'all',
  'published',
  'hidden',
  'cancelled',
  'reported',
] as const;
export type EventFilter = (typeof EVENT_FILTERS)[number];

export const USER_FILTERS = [
  'all',
  'active',
  'blocked',
  'reported',
  'new',
] as const;
export type UserFilter = (typeof USER_FILTERS)[number];

export const GROUP_FILTERS = ['all', 'active', 'inactive', 'reported'] as const;
export type GroupFilter = (typeof GROUP_FILTERS)[number];

/** „Noví za 7 dní“. */
export const NEW_USER_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const contains = (
  search: string,
): { contains: string; mode: 'insensitive' } => ({
  contains: search,
  mode: 'insensitive' as const,
});

/** Trimmed, or undefined when there is nothing to search for. */
export const normaliseSearch = (search?: string): string | undefined => {
  const trimmed = search?.trim();
  return trimmed ? trimmed : undefined;
};

/**
 * Events the superadmin sees: all but the deleted ones (the deleted are gone for them too, the
 * detail is 404). Search: the title, the organizer's nickname or name, the address and the
 * locality („Název, organizátor, místo…“). `reportedIds`: events with an open report.
 */
export const eventDirectoryWhere = (
  filter: EventFilter,
  search: string | undefined,
  reportedIds: readonly string[],
  localityId?: string,
): Prisma.EventWhereInput => {
  const and: Prisma.EventWhereInput[] = [{ status: { not: 'deleted' } }];
  // „Lokalita“: a city includes its districts, as on /akce (one level, the catalog has no deeper)
  if (localityId)
    and.push({
      OR: [{ localityId }, { locality: { parentId: localityId } }],
    });
  if (filter === 'published' || filter === 'hidden' || filter === 'cancelled')
    and.push({ status: filter });
  if (filter === 'reported') and.push({ id: { in: [...reportedIds] } });
  if (search)
    and.push({
      OR: [
        { title: contains(search) },
        { address: contains(search) },
        { locality: { name: contains(search) } },
        { organizer: { nickname: contains(search) } },
        { organizer: { name: contains(search) } },
      ],
    });
  return { AND: and };
};

/**
 * Users the superadmin sees: all but deleted accounts. Search: the name, the nickname or the
 * e-mail („Jméno nebo e-mail…“). `attentionIds`: users with an open report on them or on what
 * they run.
 */
export const userDirectoryWhere = (
  filter: UserFilter,
  search: string | undefined,
  attentionIds: readonly string[],
  now: Date,
): Prisma.UserWhereInput => {
  const and: Prisma.UserWhereInput[] = [{ deletedAt: null }];
  if (filter === 'active') and.push({ blockedAt: null });
  if (filter === 'blocked') and.push({ blockedAt: { not: null } });
  if (filter === 'reported') and.push({ id: { in: [...attentionIds] } });
  if (filter === 'new')
    and.push({
      createdAt: { gte: new Date(now.getTime() - NEW_USER_DAYS * DAY_MS) },
    });
  if (search)
    and.push({
      OR: [
        { name: contains(search) },
        { nickname: contains(search) },
        { email: contains(search) },
      ],
    });
  return { AND: and };
};

/** Groups: all of them, the inactive too. Search: the name and the locality. */
export const groupDirectoryWhere = (
  filter: GroupFilter,
  search: string | undefined,
  reportedIds: readonly string[],
): Prisma.GroupWhereInput => {
  const and: Prisma.GroupWhereInput[] = [];
  if (filter === 'active') and.push({ status: 'active' });
  // deactivated by its admin or by the superadmin (#71)
  if (filter === 'inactive')
    and.push({ status: { in: ['inactive', 'hidden'] } });
  if (filter === 'reported') and.push({ id: { in: [...reportedIds] } });
  if (search)
    and.push({
      OR: [
        { name: contains(search) },
        { locality: { name: contains(search) } },
      ],
    });
  return { AND: and };
};

/**
 * One page cut from lists shown one after another („nahlášené nahoře, pak nejbližší termín“):
 * for each list how many to skip and take, given how many each has. A list the page doesn't
 * reach gets `take: 0`.
 */
export const pageSegments = (
  sizes: readonly number[],
  page: number,
  pageSize: number,
): { skip: number; take: number }[] => {
  let skip = (Math.max(page, 1) - 1) * pageSize;
  let left = pageSize;
  return sizes.map((size) => {
    const ownSkip = Math.min(skip, size);
    skip -= ownSkip;
    const take = Math.min(left, size - ownSkip);
    left -= take;
    return { skip: ownSkip, take };
  });
};

/** An open report and what it points at, enough to say who answers for it. */
export type OpenReportRef = { targetType: string; targetId: string };

/**
 * Who answers for each open report: the reported user, an event's organizer, a group's admins,
 * a rating's author. Counted per user: „4 nahlášení na 3 cíle“ and the „S nahlášením“ filter.
 * `owners` maps `type:id` to the users behind that target.
 */
export const reportsByResponsibleUser = (
  reports: readonly OpenReportRef[],
  owners: ReadonlyMap<string, readonly string[]>,
): Map<string, { reports: number; targets: number }> => {
  const perUser = new Map<string, { reports: number; targets: Set<string> }>();
  for (const report of reports) {
    const key = `${report.targetType}:${report.targetId}`;
    const users =
      report.targetType === 'user'
        ? [report.targetId]
        : (owners.get(key) ?? []);
    for (const userId of users) {
      const entry = perUser.get(userId) ?? { reports: 0, targets: new Set() };
      entry.reports += 1;
      entry.targets.add(key);
      perUser.set(userId, entry);
    }
  }
  return new Map(
    [...perUser].map(([userId, entry]) => [
      userId,
      { reports: entry.reports, targets: entry.targets.size },
    ]),
  );
};

/** Open reports of one target by reason, the most frequent first („spam 2×“). */
export const reasonCounts = (
  reasons: readonly string[],
): { reason: string; count: number }[] => {
  const counts = new Map<string, number>();
  // the model's older `fraud` reads as spam, like in the queue
  for (const reason of reasons) {
    const key = reason === 'fraud' ? 'spam' : reason;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);
};

/**
 * The deactivated events' order (review #676, as the former page, #441): the reported first,
 * then the newest deactivation — what a superadmin looks for — and the ones without a known
 * deactivation last, by their date. Ids, for one page to be cut from.
 */
export const hiddenEventOrder = (
  events: readonly { id: string; startsAt: Date }[],
  reported: ReadonlySet<string>,
  hiddenAt: ReadonlyMap<string, Date>,
): string[] =>
  [...events]
    .sort(
      (a, b) =>
        Number(reported.has(b.id)) - Number(reported.has(a.id)) ||
        (hiddenAt.get(b.id)?.getTime() ?? -Infinity) -
          (hiddenAt.get(a.id)?.getTime() ?? -Infinity) ||
        b.startsAt.getTime() - a.startsAt.getTime() ||
        a.id.localeCompare(b.id),
    )
    .map((event) => event.id);
