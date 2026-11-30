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
 * Whether every place is taken (PO-08, review #550). When a join, an approval
 * or a lower maximum makes the event full again, the place the waitlist was
 * told of is gone: `notifiedAt` is cleared, so the next freed place is news
 * to all of them again.
 */
export function isFull(
  approvedCount: number,
  maxParticipants: number | null,
): boolean {
  return maxParticipants !== null && approvedCount >= maxParticipants;
}
