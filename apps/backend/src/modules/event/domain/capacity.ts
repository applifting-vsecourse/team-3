/**
 * Occupancy of an event (B-020): approved participations plus the people the
 * organizer says go outside the app (#556). Both count to the minimum and the
 * maximum; only the approved have names, profiles and ratings.
 */
export type Capacity = {
  /** Approved participations in the app – the people on the participant list. */
  approvedCount: number;
  /** People going outside the app (#556), entered by the organizer. */
  offAppCount: number;
  /** How many people are still needed to reach the minimum; 0 once it is reached. */
  missingToMin: number;
  /** Places left up to the maximum; never negative. Null without a maximum (no limit). */
  freeSpots: number | null;
  isFull: boolean;
};

/** The two kinds of people that take a place (#556). */
export type Headcount = { approvedCount: number; offAppCount: number };

/** Everyone who takes a place: approved in the app and going outside it (#556). */
export const takenPlaces = (headcount: Headcount): number =>
  headcount.approvedCount + headcount.offAppCount;

/** People still needed to reach the minimum, counting both kinds (#556); 0 once reached. */
export const missingToMinimum = (
  minParticipants: number,
  headcount: Headcount,
): number => Math.max(0, minParticipants - takenPlaces(headcount));

/** Whether this many more people would overfill the maximum (null: no limit). */
export const wouldOverfill = (
  maxParticipants: number | null,
  headcount: Headcount,
  joining: number,
): boolean =>
  maxParticipants !== null &&
  takenPlaces(headcount) + joining > maxParticipants;

export const computeCapacity = (
  /** `maxParticipants` null: no maximum, the event never fills up (PO 26. 11.). */
  event: {
    minParticipants: number;
    maxParticipants: number | null;
    offAppCount: number;
  },
  approvedCount: number,
): Capacity => {
  const headcount = { approvedCount, offAppCount: event.offAppCount };
  // max(0, …) also covers data where approvals overshoot the maximum
  // (e.g. the maximum was lowered after people joined).
  const freeSpots =
    event.maxParticipants === null
      ? null
      : Math.max(0, event.maxParticipants - takenPlaces(headcount));
  return {
    approvedCount,
    offAppCount: event.offAppCount,
    missingToMin: missingToMinimum(event.minParticipants, headcount),
    freeSpots,
    isFull: freeSpots === 0,
  };
};

/**
 * The „Obsazenost“ filter. `missing` (people still needed to reach the
 * minimum) is a subset of `free` (not full yet), as min ≤ max.
 */
export const CAPACITY_FILTERS = ['free', 'missing'] as const;
export type CapacityFilter = (typeof CAPACITY_FILTERS)[number];

export const matchesCapacity = (
  capacity: Capacity,
  filter: CapacityFilter,
): boolean =>
  filter === 'missing' ? capacity.missingToMin > 0 : !capacity.isFull;

const MAX_FLOOR_NEXT_STEP =
  'Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce.';

/**
 * Whether the limits may change to `changes` (B-028): max not below min, and
 * the maximum never below the people who already have a place – approved and
 * off the app (#556). Raising the off-app people past the free places is
 * refused with how many fit. A Czech message for the form, or null when
 * it's fine.
 */
export const capacityChangeProblem = (
  current: {
    approvedCount: number;
    offAppCount: number;
    minParticipants: number;
    maxParticipants: number | null;
  },
  /** `maxParticipants: null` removes the maximum; left out, it stays. */
  changes: {
    minParticipants?: number;
    maxParticipants?: number | null;
    offAppCount?: number;
  },
): string | null => {
  const min = changes.minParticipants ?? current.minParticipants;
  const max =
    changes.maxParticipants === undefined
      ? current.maxParticipants
      : changes.maxParticipants;
  const offAppCount = changes.offAppCount ?? current.offAppCount;
  if (max === null) return null;
  if (max < min) return 'Maximum nesmí být menší než minimum.';
  const taken = takenPlaces({
    approvedCount: current.approvedCount,
    offAppCount,
  });
  if (max < taken) {
    // more people off the app, not a lower maximum: say how many fit
    if (offAppCount > current.offAppCount && max >= current.approvedCount) {
      return offAppOverflowProblem(max - current.approvedCount);
    }
    // and what to do instead, the organizer stays in the form (QA-A269)
    return offAppCount === 0
      ? `Maximum nejde snížit pod počet přihlášených (${taken}). ${MAX_FLOOR_NEXT_STEP}`
      : `Maximum nejde snížit pod počet lidí, kteří jdou (${taken}: ${current.approvedCount} z aplikace a ${offAppCount} mimo ni). ${MAX_FLOOR_NEXT_STEP}`;
  }
  return null;
};

/**
 * Too many people off the app for the maximum (#556): how many fit next to
 * the approved, for the form.
 */
export const offAppOverflowProblem = (room: number): string =>
  room === 0
    ? 'Místa už zabrali přihlášení z aplikace, lidi mimo aplikaci přidat nejde.'
    : `Mimo aplikaci můžeš zadat nejvýš ${room}, víc míst akce nemá.`;
