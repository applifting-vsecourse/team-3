import { Headcount, wouldOverfill } from '@/modules/event/domain/capacity';
import {
  decideJoin,
  JoinState,
  ParticipationRefusal,
} from '@/modules/event/domain/participation';

/** Why waiting for a place was refused; the API answers 409 with the code. */
export type WaitlistRefusal =
  | Exclude<ParticipationRefusal, 'EVENT_FULL'>
  /** There is a place: join instead of waiting. */
  | 'NOT_FULL'
  /** Who manages the event (organizer, group admin) doesn't wait: they can raise the maximum. */
  | 'ORGANIZER_WAITLIST';

export type WaitlistDecision =
  { ok: true } | { ok: false; refusal: WaitlistRefusal };

/**
 * Whether a user may wait for a place on a full event (PO-08, #547): exactly
 * when joining is refused only because it is full. So everything `decideJoin`
 * checks holds here too – not on a cancelled, deactivated or started event,
 * not twice, not after being rejected or removed, not outside the group of a
 * members-only event – and an event with a free place is joined, not waited
 * for. Who manages the event – the organizer, or an admin of its group
 * (`canManage`, review #550) – raises the maximum instead. Waiting takes no
 * place and counts nowhere: it is a separate table, not a participation.
 */
export function decideWaitlist(
  state: JoinState,
  now: Date,
  canManage = false,
): WaitlistDecision {
  if (state.isOrganizer || canManage) {
    return { ok: false, refusal: 'ORGANIZER_WAITLIST' };
  }
  const join = decideJoin(state, now);
  if (join.ok) return { ok: false, refusal: 'NOT_FULL' };
  if (join.refusal === 'EVENT_FULL') return { ok: true };
  return { ok: false, refusal: join.refusal };
}

/**
 * Whether a change of the maximum can free a place (PO-08): raised, or
 * removed. Lowering it never does; the waiting hear nothing.
 */
export function raisesMaximum(
  before: number | null,
  after: number | null | undefined,
): boolean {
  if (after === undefined || before === null) return false;
  return after === null || after > before;
}

/**
 * Whether a change of the event frees a place (PO-08): a higher or removed
 * maximum, or fewer people off the app (#556) – the place is the same as one
 * left by somebody who signed off. Unchanged values (undefined) free nothing.
 */
export function freesPlace(
  before: { maxParticipants: number | null; offAppCount: number },
  changes: { maxParticipants?: number | null; offAppCount?: number },
): boolean {
  if (raisesMaximum(before.maxParticipants, changes.maxParticipants)) {
    return true;
  }
  // no maximum: never full, nobody waits
  return (
    before.maxParticipants !== null &&
    changes.offAppCount !== undefined &&
    changes.offAppCount < before.offAppCount
  );
}

/**
 * Whether every place is taken (PO-08, review #550): by the approved and by
 * the people off the app (#556). When a join, an approval, a lower maximum or
 * more people off the app make the event full again, the place the waitlist
 * was told of is gone: `notifiedAt` is cleared, so the next freed place is
 * news to all of them again.
 */
export function isFull(
  headcount: Headcount,
  maxParticipants: number | null,
): boolean {
  return wouldOverfill(maxParticipants, headcount, 1);
}

/**
 * How long one who was told of a freed place isn't told again (QA-A023). Without it,
 * leaving and joining a full event over and over sent the whole waitlist an e-mail each
 * time; Eventbrite's and Ticketmaster's waitlists send one offer and the next only after
 * it runs out. A place freed again after this is news again.
 */
export const WAITLIST_RENOTIFY_AFTER_MS = 12 * 60 * 60 * 1000;

/** Before when the last notice must be for the waiting user to hear of a place again. */
export const waitlistToldBefore = (now: Date): Date =>
  new Date(now.getTime() - WAITLIST_RENOTIFY_AFTER_MS);

/**
 * Closer to the start than this nobody gets a freed place without asking (#79): they might not
 * read of it in time and the place would stay empty. The waiting hear of it and whoever joins
 * first has it. The same 24 hours the reminder before the event asks for.
 */
export const ASSIGN_UNTIL_BEFORE_START_MS = 24 * 60 * 60 * 1000;

/**
 * Whether a freed place goes to the waitlist by itself (#79): on an event without approval,
 * until a day before the start. With approval the organizer decides who comes.
 */
export const assignsFreedPlaces = (
  event: Pick<JoinState, 'approvalMode' | 'startsAt'>,
  now: Date,
): boolean =>
  event.approvalMode === 'open' &&
  event.startsAt.getTime() - now.getTime() >= ASSIGN_UNTIL_BEFORE_START_MS;

/** The event a freed place is on, read under its lock. */
export type FreedPlaceState = Pick<
  JoinState,
  | 'eventStatus'
  | 'startsAt'
  | 'approvalMode'
  | 'maxParticipants'
  | 'approvedCount'
  | 'offAppCount'
>;

/** Somebody waiting, with what decides whether they may join now. */
export type Waiter = { userId: string } & Pick<
  JoinState,
  'isOutsideGroup' | 'existingStatus'
>;

/**
 * Who gets the free place (#79): the first of `waiters`, who come longest waiting first, that
 * could join right now (`decideJoin`); who can't is skipped. Null when nobody can, no place is
 * free, or the places here aren't given by themselves.
 */
export function nextInLine<T extends Waiter>(
  event: FreedPlaceState,
  waiters: readonly T[],
  now: Date,
): T | null {
  if (!assignsFreedPlaces(event, now)) return null;
  return (
    waiters.find(
      ({ isOutsideGroup, existingStatus }) =>
        decideJoin(
          { ...event, isOrganizer: false, isOutsideGroup, existingStatus },
          now,
        ).ok,
    ) ?? null
  );
}
