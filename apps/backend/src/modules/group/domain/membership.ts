import { GroupType, MemberRole, Membership, MembershipStatus } from './group';

/** Why a membership change is refused; the API sends it as `code` (B-053, B-054). */
export type MembershipError =
  | 'GROUP_INACTIVE'
  | 'GROUP_NOT_RECRUITING'
  | 'MEMBER_BLOCKED'
  | 'NOT_MEMBER'
  | 'LAST_ADMIN'
  | 'NOT_PENDING'
  | 'NOT_ACTIVE_MEMBER'
  | 'NOT_REMOVABLE'
  | 'NOT_BLOCKABLE'
  | 'NOT_BLOCKED';

/**
 * Joining (US-17): a public group takes the user in at once, a closed one
 * records a request for an admin. Asking again changes nothing, so a double
 * click doesn't fail. A group that paused recruiting (#606) takes nobody new,
 * not even as a request; who is in or waits already stays as they are.
 */
export function decideJoin(
  group: {
    type: GroupType;
    status: 'active' | 'inactive' | 'hidden';
    recruitingPaused: boolean;
  },
  existing: Membership | null,
):
  | { kind: 'create'; status: 'active' | 'pending' }
  | { kind: 'unchanged'; status: MembershipStatus }
  | { kind: 'error'; error: MembershipError } {
  if (group.status !== 'active')
    return { kind: 'error', error: 'GROUP_INACTIVE' };
  if (existing?.status === 'blocked') {
    return { kind: 'error', error: 'MEMBER_BLOCKED' };
  }
  if (existing) return { kind: 'unchanged', status: existing.status };
  if (group.recruitingPaused) {
    return { kind: 'error', error: 'GROUP_NOT_RECRUITING' };
  }
  return {
    kind: 'create',
    status: group.type === 'public' ? 'active' : 'pending',
  };
}

/**
 * Leaving at any time (US-17), also withdrawing a pending request. The last
 * active admin can't leave, the group would have nobody to run it (B-054).
 * A block is the admin's decision and stays.
 */
export function decideLeave(
  existing: Membership | null,
  activeAdminCount: number,
): { kind: 'delete' } | { kind: 'error'; error: MembershipError } {
  if (!existing || existing.status === 'blocked') {
    return { kind: 'error', error: 'NOT_MEMBER' };
  }
  if (
    existing.role === 'admin' &&
    existing.status === 'active' &&
    activeAdminCount <= 1
  ) {
    return { kind: 'error', error: 'LAST_ADMIN' };
  }
  return { kind: 'delete' };
}

/**
 * „Předat správcovství“ (#466): an admin hands the group over to an active
 * member, who becomes its admin while the giver becomes a member — and may
 * then leave, which the last admin can't (LAST_ADMIN). Only to someone in
 * the group: not a request, a block, an admin already, or oneself.
 */
export function decideAdminTransfer(
  target: Membership | null,
  isSelf: boolean,
): { kind: 'ok' } | { kind: 'error'; error: MembershipError } {
  if (
    isSelf ||
    !target ||
    target.status !== 'active' ||
    target.role === 'admin'
  ) {
    return { kind: 'error', error: 'NOT_ACTIVE_MEMBER' };
  }
  return { kind: 'ok' };
}

/**
 * „Odebrat ze skupiny“ (#63): an admin removes an active member, who may
 * join or ask again later. Never an admin — all admins are equal (B-054), so
 * one can't push another out — nor oneself: that is „Odejít ze skupiny“.
 */
export function decideRemoval(
  target: Membership | null,
  isSelf: boolean,
): { kind: 'ok' } | { kind: 'error'; error: MembershipError } {
  if (
    isSelf ||
    !target ||
    target.status !== 'active' ||
    target.role !== 'member'
  ) {
    return { kind: 'error', error: 'NOT_REMOVABLE' };
  }
  return { kind: 'ok' };
}

/**
 * „Zablokovat“ (#63): an admin blocks an active member or someone whose
 * request waits (team decision 4. 12.: a pushy applicant can't keep asking).
 * The blocked user sees none of the group's events and can't join again
 * until an admin unblocks them. Not an admin (B-054), not oneself, not
 * someone already blocked.
 */
export function decideBlock(
  target: Membership | null,
  isSelf: boolean,
): { kind: 'ok' } | { kind: 'error'; error: MembershipError } {
  if (
    isSelf ||
    !target ||
    target.status === 'blocked' ||
    target.role !== 'member'
  ) {
    return { kind: 'error', error: 'NOT_BLOCKABLE' };
  }
  return { kind: 'ok' };
}

/**
 * „Odblokovat“ (#63, team decision 4. 12.): the block goes and so does the
 * membership — they are back where they were before ever joining, free to
 * join or ask again.
 */
export function decideUnblock(
  target: Membership | null,
): { kind: 'ok' } | { kind: 'error'; error: MembershipError } {
  return target?.status === 'blocked'
    ? { kind: 'ok' }
    : { kind: 'error', error: 'NOT_BLOCKED' };
}

/** An admin approves or rejects only a request that is still pending. */
export function decideRequest(
  existing: Membership | null,
): { kind: 'ok' } | { kind: 'error'; error: MembershipError } {
  return existing?.status === 'pending'
    ? { kind: 'ok' }
    : { kind: 'error', error: 'NOT_PENDING' };
}

/** A person in the group's management (Figma D-07: Žádosti, Členové). */
export type GroupMemberEntry = {
  userId: string;
  /** #346: the full name; the response sends it only to the close (an admin sees all of them) */
  name: string;
  nickname: string;
  role: MemberRole;
  /** When they asked (a request) or joined (a member). */
  since: Date;
  /** The applicant's message to the admins (#175); null for a member. */
  message: string | null;
  /** #352: a member who came through an invite, and which kind; null otherwise. */
  joinedVia: 'link' | 'email' | null;
};

export type GroupMembers = {
  /** Pending requests, oldest first. */
  requests: GroupMemberEntry[];
  /** Active members, admins first, then in the order they joined. */
  members: GroupMemberEntry[];
  /** Blocked users (#63), most recently blocked first; `since` is when. */
  blocked: GroupMemberEntry[];
};
