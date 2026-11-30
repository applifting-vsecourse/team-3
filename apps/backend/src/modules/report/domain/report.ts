/** „Nahlásit“ (#542, PO-17): what a signed-in user can report and why. */

export const REPORT_NOTE_MAX_LENGTH = 500;

/** An event's detail and a public profile have „Nahlásit“; the other targets of the model wait. */
export const REPORT_TARGET_TYPES = ['event', 'user'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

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

/** What the decision needs, read under the reporter's lock. */
export type ReportState = {
  /** The reporter is the event's organizer or the user themselves. */
  isOwnTarget: boolean;
  /** The reporter already has an open report of this target. */
  hasOpenReport: boolean;
};

export type ReportRefusal = 'OWN_EVENT' | 'CANNOT_REPORT_SELF';

/**
 * `created`: a new open report. `duplicate`: one is open already, nothing new is written and the
 * reporter hears the same as the first time (#542: one open report per reporter and target).
 */
export type ReportDecision =
  | { ok: true; outcome: 'created' | 'duplicate' }
  | { ok: false; refusal: ReportRefusal };

export const decideReport = (
  targetType: ReportTargetType,
  state: ReportState,
): ReportDecision => {
  if (state.isOwnTarget) {
    return {
      ok: false,
      refusal: targetType === 'event' ? 'OWN_EVENT' : 'CANNOT_REPORT_SELF',
    };
  }
  return { ok: true, outcome: state.hasOpenReport ? 'duplicate' : 'created' };
};
