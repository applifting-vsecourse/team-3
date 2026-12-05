/** „Nahlásit“ (#542, PO-17; #67): what a signed-in user can report and why. */

export const REPORT_NOTE_MAX_LENGTH = 500;

/**
 * An event's detail, a public profile, a group's page (#67) and any rating, with or without a
 * comment (#67: a spiteful 1★ needs no words to be reported):
 * `rating` is a participant's rating of an event and its organizer, `participant_rating` an
 * organizer's rating of a participant (B-061: a targetId alone wouldn't tell the table).
 */
export const REPORT_TARGET_TYPES = [
  'event',
  'user',
  'group',
  'rating',
  'participant_rating',
] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const isRatingTarget = (
  targetType: ReportTargetType,
): targetType is 'rating' | 'participant_rating' =>
  targetType === 'rating' || targetType === 'participant_rating';

/**
 * The dialog's reasons: Spam nebo podvod, Nevhodný obsah, Nebezpečné chování, Něco jiného.
 * The model's `fraud` is left out: „spam“ covers both.
 */
export const REPORT_REASONS = [
  'spam',
  'inappropriate',
  'dangerous',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type NewReport = {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  /** Trimmed; null without one. */
  note: string | null;
};

/**
 * A reported rating as it was when reported (#67): its author may still edit it for 14 days
 * (B-060), so the superadmin decides about the words that were reported, not the later ones.
 * `stars` are the event's (rating) or the participant's (participant_rating); `organizerStars`
 * only a rating has; `comment` is null for stars alone.
 */
export type RatingSnapshot = {
  stars: number;
  organizerStars: number | null;
  /** Null for stars alone. */
  comment: string | null;
};

const isStars = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);

/**
 * The stored snapshot read back from the JSON column; null for every report without one: other
 * targets, reports from before the column, and once the rating's author deleted their account.
 */
export const toRatingSnapshot = (value: unknown): RatingSnapshot | null => {
  if (typeof value !== 'object' || value === null) return null;
  const { stars, organizerStars, comment } = value as Record<string, unknown>;
  if (!isStars(stars)) return null;
  if (comment !== null && typeof comment !== 'string') return null;
  if (organizerStars !== null && !isStars(organizerStars)) return null;
  return { stars, organizerStars, comment };
};

/** What the decision needs, read under the reporter's lock. */
export type ReportState = {
  /**
   * The target is the reporter's own: their event or one they manage as the group's admin,
   * themselves, a group they run, a rating they wrote.
   */
  isOwnTarget: boolean;
  /** A deactivated group (#67): its page says so and there is nothing left to act on. */
  isInactive?: boolean;
  /** The reporter already has an open report of this target. */
  hasOpenReport: boolean;
};

export type ReportRefusal =
  | 'OWN_EVENT'
  | 'CANNOT_REPORT_SELF'
  | 'OWN_GROUP'
  | 'OWN_RATING'
  | 'GROUP_INACTIVE';

const OWN_REFUSALS: Record<ReportTargetType, ReportRefusal> = {
  event: 'OWN_EVENT',
  user: 'CANNOT_REPORT_SELF',
  group: 'OWN_GROUP',
  rating: 'OWN_RATING',
  participant_rating: 'OWN_RATING',
};

/**
 * `created`: a new open report. `duplicate`: one is open already and nothing new is written
 * (#542: one open report per reporter and target); the reporter hears that they already
 * reported it and the superadmin is on it (#67).
 */
export type ReportDecision =
  | { ok: true; outcome: 'created' | 'duplicate' }
  | { ok: false; refusal: ReportRefusal };

export const decideReport = (
  targetType: ReportTargetType,
  state: ReportState,
): ReportDecision => {
  if (state.isOwnTarget) {
    return { ok: false, refusal: OWN_REFUSALS[targetType] };
  }
  if (state.isInactive) return { ok: false, refusal: 'GROUP_INACTIVE' };
  return { ok: true, outcome: state.hasOpenReport ? 'duplicate' : 'created' };
};

/**
 * How the superadmin closed a report (#596): `action_taken` = the target was deactivated,
 * blocked or deleted (status `resolved`), `dismissed` = nothing was wrong with it (`rejected`).
 */
export const REPORT_OUTCOMES = ['action_taken', 'dismissed'] as const;
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];
