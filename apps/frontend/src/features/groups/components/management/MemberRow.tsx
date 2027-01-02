import { PersonRow } from "@/components/PersonRow/PersonRow"
import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { memberDescription } from "@/features/groups/lib/memberDescription"

import { PersonRowButton } from "./PersonRowButton"

/** One member in the management; a tap opens what the admin can do with them, never with oneself. */
export function MemberRow({
  member,
  isViewer,
  onSelect,
}: {
  member: GroupMemberEntry
  isViewer: boolean
  onSelect: () => void
}) {
  return (
    <li className="min-w-0">
      {isViewer ? (
        <PersonRow
          name={member.nickname}
          fullName={member.fullName}
          photoKey={member.photoKey}
          description={`${memberDescription(member)} (ty)`}
          className="py-2"
        />
      ) : (
        <PersonRowButton
          person={{
            name: member.nickname,
            fullName: member.fullName,
            photoKey: member.photoKey,
          }}
          description={memberDescription(member)}
          label={`Možnosti: ${personLabel(member)}`}
          onSelect={onSelect}
          data-member-actions={member.userId}
        />
      )}
    </li>
  )
}
