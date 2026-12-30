import { Ban, UserMinus } from "lucide-react"

import { PersonRow } from "@/components/PersonRow/PersonRow"
import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"

import { MemberActionsMenu } from "./MemberActionsMenu"

/**
 * „Člen skupiny · přes odkaz“ (#352): whoever came through an invite nobody approved, so the
 * admins can tell — and remove someone they didn't mean to invite.
 */
const memberDescription = (member: GroupMemberEntry): string => {
  const role = member.role === "admin" ? "Správce skupiny" : "Člen skupiny"
  if (member.joinedVia === "link") return `${role} · přes odkaz s pozvánkou`
  if (member.joinedVia === "email") return `${role} · přes pozvánku e-mailem`
  return role
}

type MemberRowProps = {
  member: GroupMemberEntry
  /** Asks first; an admin can be neither removed nor blocked here. */
  onRemove: (kind: "remove" | "block-member") => void
}

/** One member in the group's management, with „⋯“ at the row's right edge. */
export function MemberRow({ member, onRemove }: MemberRowProps) {
  return (
    <li className="min-w-0">
      <PersonRow
        name={member.nickname}
        fullName={member.fullName}
        userId={member.userId}
        description={memberDescription(member)}
        endAction={
          member.role === "member" ? (
            <MemberActionsMenu
              userId={member.userId}
              name={personLabel(member)}
              actions={[
                {
                  label: "Odebrat ze skupiny",
                  icon: <UserMinus aria-hidden />,
                  onSelect: () => onRemove("remove"),
                },
                {
                  label: "Zablokovat",
                  icon: <Ban aria-hidden />,
                  onSelect: () => onRemove("block-member"),
                },
              ]}
            />
          ) : undefined
        }
      />
    </li>
  )
}
