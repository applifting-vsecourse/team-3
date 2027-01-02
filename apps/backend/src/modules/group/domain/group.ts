import type { PersonNameRow } from '@/modules/person/domain/person-name';
import { compareCzech } from '@/shared/text/czech-order';

export const GROUP_TYPES = ['public', 'closed'] as const;
/** `public`: anyone joins at once; `closed`: membership is requested and an admin approves it (#46). */
export type GroupType = (typeof GROUP_TYPES)[number];

export type MemberRole = 'admin' | 'member';
/** `blocked` is set by an admin (#63); a blocked user can't join again. */
export type MembershipStatus = 'pending' | 'active' | 'blocked';
export type Membership = { role: MemberRole; status: MembershipStatus };

export const GROUP_NAME_MAX_LENGTH = 80;
export const GROUP_DESCRIPTION_MAX_LENGTH = 2000;

/** Why the upcoming events of a deactivated group are cancelled (B-051, B-055). */
export const GROUP_INACTIVE_CANCEL_REASON = 'Skupina už není aktivní';

/** Filters of the group list (B-052, sprint 2: activity + locality, PO 19. 10.). */
export type GroupFilters = {
  /** A city includes all its districts ("Praha" = Praha 1–22), a district only itself. */
  localityId?: string;
  /** Activities and whole categories add up (OR). */
  activityIds?: string[];
  categoryIds?: string[];
  /** Words in the name or the description, ignoring case and diacritics; all of them (#535). */
  q?: string;
  /** Only groups with an upcoming published event, members-only too (#535). */
  upcoming?: boolean;
};

/** A group as listed on /skupiny. */
export type GroupSummary = {
  id: string;
  name: string;
  type: GroupType;
  activity: {
    id: string;
    slug: string;
    name: string;
    category: { id: string; slug: string; name: string; icon: string };
  };
  locality: { id: string; slug: string; name: string };
  /** Approved members only (status `active`); pending requests don't count. */
  memberCount: number;
  /** The admins' own photo (#77), served at `/api/images/:key`; null = the activity's photo. */
  imageKey: string | null;
  /**
   * The signed-in viewer's own membership (QA-05), so a card says „Jsi
   * členem“ instead of inviting them in; absent or null for a visitor.
   */
  viewerMembership?: Membership | null;
  /** „Nabíráme nové členy“ is off: no new member or request until an admin turns it back on. */
  recruitingPaused: boolean;
};

/**
 * A group that meets (#182): with the start of its next event, only to order
 * the landing page. It never goes out, the event may be members-only (B-026).
 */
export type RecruitingGroup = GroupSummary & { nextEventAt: Date };

/** A group on its own page. */
export type GroupDetail = GroupSummary & {
  description: string | null;
  status: 'active' | 'inactive' | 'hidden';
  /** Active admins, first appointed first. */
  admins: PersonNameRow[];
  /** The signed-in viewer's own membership; null for a visitor or a non-member. */
  viewerMembership: Membership | null;
  /** When it was last saved; the edit form sends it back (QA-A434). */
  updatedAt?: Date;
};

/** What the founder fills in (D-06) and an admin can change later (D-07). */
export type GroupInput = {
  name: string;
  description: string | null;
  activityId: string;
  localityId: string;
  type: GroupType;
};

/** What an admin can change: the form's fields, and the pause of recruiting (#606). */
export type GroupPatch = Partial<GroupInput> & { recruitingPaused?: boolean };

/** A group on „Moje“ (B-056): my own membership comes with it. */
export type MyGroup = GroupSummary & {
  membership: Membership & { status: 'active' | 'pending' };
  /**
   * Requests waiting for the admins (Moje › Skupiny › Spravuju, #304); null unless I am
   * an active admin, as `pendingRequests` of an event is only the organizer's business.
   */
  pendingRequests: number | null;
};

/** „Moje“: my requests waiting for approval on top, then my groups, each by name. */
export const sortMyGroups = (groups: MyGroup[]): MyGroup[] =>
  [...groups].sort(
    (a, b) =>
      Number(b.membership.status === 'pending') -
        Number(a.membership.status === 'pending') ||
      compareCzech(a.name, b.name),
  );

/**
 * /skupiny (#370): by name in Czech order (Š between S and T), the id breaking
 * ties, so the cut-off at the list's limit takes the groups in the order shown.
 */
export const orderGroupsByName = <T extends { id: string; name: string }>(
  groups: readonly T[],
): T[] =>
  [...groups].sort(
    (a, b) =>
      compareCzech(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
