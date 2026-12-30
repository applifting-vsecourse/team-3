import type { GroupDetail } from "@/features/groups/api/groupSchemas"

/** The viewer's relation to the group, which decides what its page offers them. */
export type MembershipState =
  | "inactive"
  | "blocked"
  | "invited"
  | "paused"
  | "visitor"
  | "admin"
  | "member"
  | "pending"
  /** A signed-in non-member of a closed group asks, of a public one joins. */
  | "request"
  | "join"

export function membershipState(
  group: Pick<GroupDetail, "status" | "type" | "viewerMembership" | "recruitingPaused">,
  { isSignedIn, hasUsableInvite }: { isSignedIn: boolean; hasUsableInvite: boolean },
): MembershipState {
  const membership = group.viewerMembership
  if (group.status !== "active") return "inactive"
  if (membership?.status === "blocked") return "blocked"
  // an admin invites on purpose: in at once, also instead of a request that waits, and while the
  // group recruits nobody else
  if (hasUsableInvite && membership?.status !== "active") return "invited"
  if (group.recruitingPaused && !membership) return "paused"
  if (!isSignedIn) return "visitor"
  if (membership?.status === "active") return membership.role
  if (membership?.status === "pending") return "pending"
  return group.type === "closed" ? "request" : "join"
}

/** In the group without running it; unlike the state `member`, also in a deactivated group. */
export const isPlainMember = ({ viewerMembership }: Pick<GroupDetail, "viewerMembership">) =>
  viewerMembership?.status === "active" && viewerMembership.role === "member"

/** What follows the click, under the main button where there is room for it; null = nothing to add. */
export function membershipHint(state: MembershipState, type: GroupDetail["type"]): string | null {
  switch (state) {
    case "invited":
      return "Máš pozvánku od správce, přidáš se bez schvalování."
    case "visitor":
      return type === "closed"
        ? "Správce žádost schválí. Po přihlášení tě vrátíme sem."
        : "Po přihlášení nebo registraci tě vrátíme sem."
    case "request":
      return "Správce žádost schválí nebo zamítne."
    default:
      return null
  }
}
