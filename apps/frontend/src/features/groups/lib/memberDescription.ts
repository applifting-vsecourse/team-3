import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"

/**
 * „Člen skupiny · přes odkaz“: whoever came through an invite nobody approved, so the
 * admins can tell — and remove someone they didn't mean to invite.
 */
export const memberDescription = (member: GroupMemberEntry): string => {
  const role = member.role === "admin" ? "Správce skupiny" : "Člen skupiny"
  if (member.joinedVia === "link") return `${role} · přes odkaz`
  if (member.joinedVia === "email") return `${role} · přes e-mail`
  return role
}
