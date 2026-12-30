/** What the organizer paid for: the event on top of the lists, or shown to the people it fits. */
export const PLACEMENT_KINDS = ['topping', 'promotion'] as const;
export type PlacementKind = (typeof PLACEMENT_KINDS)[number];

/** A used topping or promotion as the database has it, with its event. */
export type PlacementRow = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  refundedAt: Date | null;
  event: { id: string; title: string; status: string; startsAt: Date };
};

export type Placement = {
  id: string;
  kind: PlacementKind;
  event: { id: string; title: string };
  startsAt: Date;
  /** When it ends or ended: sooner than bought for once the event was cancelled or started. */
  endsAt: Date;
  isRunning: boolean;
};

const earliest = (dates: readonly Date[]): Date =>
  new Date(Math.min(...dates.map((date) => date.getTime())));

const toPlacement = (
  kind: PlacementKind,
  row: PlacementRow,
  now: Date,
): Placement => {
  const { refundedAt, event } = row;
  // the start may have moved closer since: nothing is shown on top once the event begins
  const endsAt = earliest([
    row.endsAt,
    event.startsAt,
    ...(refundedAt ? [refundedAt] : []),
  ]);
  return {
    id: row.id,
    kind,
    event: { id: event.id, title: event.title },
    startsAt: row.startsAt,
    endsAt,
    isRunning:
      refundedAt === null && event.status === 'published' && endsAt > now,
  };
};

/** Both services in one overview, the newest first. */
export const placementsOf = (
  rows: {
    toppings: readonly PlacementRow[];
    promotions: readonly PlacementRow[];
  },
  now: Date,
): Placement[] =>
  [
    ...rows.toppings.map((row) => toPlacement('topping', row, now)),
    ...rows.promotions.map((row) => toPlacement('promotion', row, now)),
  ].sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
