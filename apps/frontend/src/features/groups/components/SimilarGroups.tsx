import { useId } from "react"
import { useQuery } from "@tanstack/react-query"

import { cn } from "@/lib/utils"

import { similarGroupsQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { GroupCard } from "@/features/groups/components/GroupCard"

type SimilarGroupsProps = {
  groupId: string
  /** The signed-in viewer: each card carries their own membership (QA-05). */
  viewerId: string | null
}

/**
 * „Podobné skupiny“ (#361): on a group's page up to four active groups of the same activity, the
 * same locality first, then the nearest — another one when this one doesn't suit. The cards of
 * the list; it is the group page's counterpart of the event detail's „Podobné akce“ (#351), with
 * the same look. Nothing at all while it loads, when it fails or when there is no other group:
 * an extra never shows a skeleton, an error or an empty box.
 */
export function SimilarGroups({ groupId, viewerId }: SimilarGroupsProps) {
  const headingId = useId()
  const { data: groups } = useQuery(similarGroupsQueryOptions(groupId, viewerId))
  if (!groups?.length) return null
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3"
    >
      <h2
        id={headingId}
        className="type-card-heading"
      >
        Podobné skupiny
      </h2>
      <ul
        className={cn(
          "grid grid-cols-1 gap-3 md:gap-6",
          groups.length === 1 ? undefined : "md:grid-cols-2",
        )}
      >
        {groups.map((group) => (
          <li key={group.id}>
            <GroupCard
              group={group}
              titleAs="h3"
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
