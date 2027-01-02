import { missingToMinimum } from '@/modules/event/domain/capacity';

/** What the organizer paid for: the event on top of the lists, or shown to the people it fits. */
export const PLACEMENT_KINDS = ['topping', 'promotion'] as const;
export type PlacementKind = (typeof PLACEMENT_KINDS)[number];

/** A used topping or promotion as the database has it, with its event and who is in or waits. */
export type PlacementRow = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  refundedAt: Date | null;
  event: {
    id: string;
    title: string;
    status: string;
    startsAt: Date;
    cancelledAt: Date | null;
    visibility: string;
    organizerUserId: string;
    minParticipants: number;
    offAppCount: number;
    imageKey: string | null;
    activity: { slug: string };
    /** The approved and the pending ones. */
    participations: {
      userId: string;
      status: string;
      approvedAt: Date | null;
    }[];
  };
};

export type Placement = {
  id: string;
  kind: PlacementKind;
  /** With what its picture is made of: its own image, or else the activity's photo. */
  event: {
    id: string;
    title: string;
    imageKey: string | null;
    activity: { slug: string };
  };
  startsAt: Date;
  /** When it ends or ended: sooner than bought for once the event was cancelled or started. */
  endsAt: Date;
  isRunning: boolean;
  /** The event was cancelled and the topping or promotion went back to the balance. */
  isRefunded: boolean;
  /** A promotion that had reached people ended with the cancelled event and didn't go back. */
  isCutShort: boolean;
  /**
   * People approved from its start to its end, the organizer left out. They joined meanwhile;
   * nothing says it brought them. Null once the event isn't the payer's any more.
   */
  newPeople: number | null;
  /** Requests waiting on an event still ahead; 0 otherwise. */
  pendingCount: number;
  /** People the event still needs to its minimum. */
  missingToMin: number;
  /**
   * It is over, the event is ahead and short of people, and nothing else runs on it: the overview
   * offers „Zviditelnit akci“. Only on the event's latest one, and only where the organizer may
   * top or promote it at all.
   */
  canMakeVisible: boolean;
};

const earliest = (dates: readonly Date[]): Date =>
  new Date(Math.min(...dates.map((date) => date.getTime())));

const isAhead = (event: PlacementRow['event'], now: Date): boolean =>
  event.status === 'published' && event.startsAt > now;

/**
 * What I paid for stays in my overview after I handed the event over, but the event is someone
 * else's then: how many joined, wait or are missing is its organizer's to see, not mine.
 */
const withoutEventState = (placement: Placement): Placement => ({
  ...placement,
  newPeople: null,
  pendingCount: 0,
  missingToMin: 0,
});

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
  const approved = event.participations.filter(
    ({ status }) => status === 'approved',
  );
  const isGuest = ({ userId }: { userId: string }): boolean =>
    userId !== event.organizerUserId;
  return {
    id: row.id,
    kind,
    event: {
      id: event.id,
      title: event.title,
      imageKey: event.imageKey,
      activity: { slug: event.activity.slug },
    },
    startsAt: row.startsAt,
    endsAt,
    isRunning:
      refundedAt === null && event.status === 'published' && endsAt > now,
    isRefunded: refundedAt !== null,
    // cancelling ends it at its own moment (`endEventPromotions`); one over before had its run
    isCutShort:
      refundedAt === null &&
      event.cancelledAt !== null &&
      row.endsAt.getTime() === event.cancelledAt.getTime(),
    newPeople: approved
      .filter(isGuest)
      .filter(
        ({ approvedAt }) =>
          approvedAt !== null &&
          approvedAt >= row.startsAt &&
          approvedAt <= endsAt,
      ).length,
    pendingCount: isAhead(event, now)
      ? event.participations
          .filter(isGuest)
          .filter(({ status }) => status === 'pending').length
      : 0,
    missingToMin: missingToMinimum(event.minParticipants, {
      approvedCount: approved.length,
      offAppCount: event.offAppCount,
    }),
    canMakeVisible: false,
  };
};

/**
 * Both services in one overview: first what is over on an event still short of people, then the
 * newest first.
 */
export const placementsOf = (
  rows: {
    toppings: readonly PlacementRow[];
    promotions: readonly PlacementRow[];
  },
  userId: string,
  now: Date,
): Placement[] => {
  const all = [
    ...rows.toppings.map((row) => ({ row, kind: 'topping' as const })),
    ...rows.promotions.map((row) => ({ row, kind: 'promotion' as const })),
  ]
    .map(({ row, kind }) => {
      const placement = toPlacement(kind, row, now);
      return {
        event: row.event,
        placement:
          row.event.organizerUserId === userId
            ? placement
            : withoutEventState(placement),
      };
    })
    .sort(
      (a, b) => b.placement.startsAt.getTime() - a.placement.startsAt.getTime(),
    );
  const running = new Set(
    all
      .filter(({ placement }) => placement.isRunning)
      .map(({ event }) => event.id),
  );
  const seen = new Set<string>();
  const placements = all.map(({ event, placement }) => {
    // the event's newest one carries the offer, the older ones are only history
    const isLatest = !seen.has(event.id);
    seen.add(event.id);
    return {
      ...placement,
      canMakeVisible:
        isLatest &&
        !running.has(event.id) &&
        isAhead(event, now) &&
        event.visibility === 'public' &&
        event.organizerUserId === userId &&
        placement.missingToMin > 0,
    };
  });
  return [
    ...placements.filter(({ canMakeVisible }) => canMakeVisible),
    ...placements.filter(({ canMakeVisible }) => !canMakeVisible),
  ];
};
