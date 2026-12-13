import type { Prisma } from '@/generated/prisma/client';

/**
 * „Historie zásahů“ (#71, Figma S-01h): every intervention and dismissal, newest first.
 * The chips: all, by what it was about, the dismissals, the reverted ones.
 */
export const HISTORY_FILTERS = [
  'all',
  'event',
  'group',
  'user',
  'rating',
  'dismissed',
  'reverted',
] as const;
export type HistoryFilter = (typeof HISTORY_FILTERS)[number];

/** „Období“: the last 7, 30 or 90 days, or all of it. */
export const HISTORY_PERIODS = ['all', '7d', '30d', '90d'] as const;
export type HistoryPeriod = (typeof HISTORY_PERIODS)[number];

export const HISTORY_PAGE_SIZE = 20;
/** The CSV takes everything the filters match, up to this many rows. */
export const HISTORY_EXPORT_LIMIT = 5000;

export type HistoryParams = {
  filter: HistoryFilter;
  period: HistoryPeriod;
  /** Searched in the reason, the admin's name and the target's name. */
  q: string;
  page: number;
};

const PERIOD_DAYS: Record<Exclude<HistoryPeriod, 'all'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
};
const DAY_MS = 24 * 60 * 60 * 1000;

const FILTER_WHERE: Record<HistoryFilter, Prisma.ModerationActionWhereInput> = {
  all: {},
  event: { targetType: 'event' },
  group: { targetType: 'group' },
  user: { targetType: 'user' },
  rating: { targetType: { in: ['rating', 'participant_rating'] } },
  dismissed: { type: 'dismiss_reports' },
  reverted: { revertedAt: { not: null } },
};

/**
 * The rows of the history. The events a block deactivated („Jen deaktivovat“) belong to the
 * block (`parentId`) and come back with it: no rows of their own. `targetIds` are the targets
 * whose name matches the search, found beforehand.
 */
export function historyWhere(
  params: Pick<HistoryParams, 'filter' | 'period' | 'q'>,
  now: Date,
  targetIds: readonly string[],
): Prisma.ModerationActionWhereInput {
  const q = params.q.trim();
  const where: Prisma.ModerationActionWhereInput = {
    parentId: null,
    ...FILTER_WHERE[params.filter],
  };
  if (params.period !== 'all') {
    where.createdAt = {
      gte: new Date(now.getTime() - PERIOD_DAYS[params.period] * DAY_MS),
    };
  }
  if (q) {
    where.OR = [
      { reason: { contains: q, mode: 'insensitive' } },
      { admin: { name: { contains: q, mode: 'insensitive' } } },
      ...(targetIds.length > 0 ? [{ targetId: { in: [...targetIds] } }] : []),
    ];
  }
  return where;
}

export type RevertRefusal = 'ALREADY_REVERTED' | 'NOT_REVERTIBLE';

/** What „Vrátit“ does, by the kind of intervention. */
export type RevertPlan =
  'unblock' | 'unhide' | 'unhide-group' | 'restore-rating';

/**
 * Whether the intervention can be reverted (B-063: „Zásah jde vrátit“). A dismissal isn't an
 * intervention; a deleted event isn't coming back; a deactivation a block made goes back with
 * the block.
 */
export function decideRevert(action: {
  type: string;
  revertedAt: Date | null;
  parentId: string | null;
}): { ok: true; plan: RevertPlan } | { ok: false; refusal: RevertRefusal } {
  if (action.revertedAt) return { ok: false, refusal: 'ALREADY_REVERTED' };
  if (action.parentId) return { ok: false, refusal: 'NOT_REVERTIBLE' };
  switch (action.type) {
    case 'block_user':
      return { ok: true, plan: 'unblock' };
    case 'hide_event':
      return { ok: true, plan: 'unhide' };
    case 'hide_group':
      return { ok: true, plan: 'unhide-group' };
    case 'delete_rating':
      return { ok: true, plan: 'restore-rating' };
    default:
      return { ok: false, refusal: 'NOT_REVERTIBLE' };
  }
}

/** Whether the row offers „Vrátit“. */
export const canRevert = (action: {
  type: string;
  revertedAt: Date | null;
  parentId: string | null;
}): boolean => decideRevert(action).ok;

export const ACTION_LABELS: Record<string, string> = {
  block_user: 'Blokace uživatele',
  hide_event: 'Deaktivace akce',
  hide_group: 'Deaktivace skupiny',
  delete_event: 'Smazání akce',
  delete_rating: 'Smazání hodnocení',
  dismiss_reports: 'Zamítnutí nahlášení',
};

export const TARGET_LABELS: Record<string, string> = {
  event: 'Akce',
  group: 'Skupina',
  user: 'Uživatel',
  rating: 'Hodnocení',
  participant_rating: 'Hodnocení účastníka',
};

export type HistoryCsvRow = {
  at: Date;
  by: string;
  type: string;
  targetType: string;
  targetLabel: string | null;
  reason: string;
  reportCount: number;
  revertedAt: Date | null;
};

const pragueTime = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'Europe/Prague',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: 'numeric',
  minute: '2-digit',
});

// Excel reads the file as UTF-8 only with it
const BOM = String.fromCharCode(0xfeff);

/**
 * A cell Excel reads as text: one that starts like a formula („=“, „+“, „-“, „@“, a tab or a
 * carriage return — a title, a name or a reason someone else wrote) gets an apostrophe first,
 * so opening the export never runs it (OWASP: CSV injection, review #701).
 */
const csvCell = (value: string): string => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/**
 * The export (#71: „export CSV“): semicolons and a BOM, so Excel in Czech opens it in columns
 * with the diacritics right; times in Prague.
 */
export function historyCsv(rows: readonly HistoryCsvRow[]): string {
  const header = [
    'Kdy',
    'Kdo',
    'Zásah',
    'Typ cíle',
    'Cíl',
    'Důvod',
    'Nahlášení',
    'Stav',
  ];
  const lines = rows.map((row) =>
    [
      pragueTime.format(row.at),
      row.by,
      ACTION_LABELS[row.type] ?? row.type,
      TARGET_LABELS[row.targetType] ?? row.targetType,
      row.targetLabel ?? '–',
      row.reason,
      String(row.reportCount),
      // as the row's badge (Figma S-01h): a dismissal „platí“ too
      row.revertedAt ? `Vráceno ${pragueTime.format(row.revertedAt)}` : 'Platí',
    ]
      .map(csvCell)
      .join(';'),
  );
  return `${BOM}${[header.join(';'), ...lines].join('\r\n')}\r\n`;
}
