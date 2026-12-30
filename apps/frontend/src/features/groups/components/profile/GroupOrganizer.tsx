import { PersonRow } from "@/components/PersonRow/PersonRow"
import { ratingSummaryLabel } from "@/lib/ratingSummary"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { GroupCard } from "@/features/groups/components/list/GroupCard"

/**
 * Figma A-05g, „Pořádá“ on the detail of a group's event (#70): the group's
 * card, linking to its page, and under it the group's rating (#98) and who runs it.
 */
export function GroupOrganizer({ group }: { group: GroupDetail }) {
  return (
    <>
      <GroupCard
        group={group}
        titleAs="h3"
      />
      {/* „Skupina ·“ as in „Od dobře hodnocených“: it is the group's rating, not this event's */}
      {group.rating ? (
        <p className="text-caption font-medium text-muted-foreground">
          Skupina · {ratingSummaryLabel(group.rating)}
        </p>
      ) : null}
      <ul>
        {group.admins.map((admin) => (
          <li
            key={admin.id}
            // Figma: Person row ends with a hairline
            className="border-b border-border py-3"
          >
            <PersonRow
              name={admin.nickname}
              fullName={admin.fullName}
              userId={admin.id}
              description="Správce skupiny"
            />
          </li>
        ))}
      </ul>
    </>
  )
}
