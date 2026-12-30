import { useId } from "react"

import type { MyGroup } from "@/features/groups/api/groupSchemas"
import { MY_GROUP_TYPE, runningFacts } from "@/features/groups/lib/myGroups"

import { GroupCard } from "./GroupCard"
import { GROUP_GRID } from "./GroupList"

/** A section of my groups, left out while empty (C-04, C-05). */
export function MyGroupsSection({ title, groups }: { title: string; groups: MyGroup[] }) {
  const headingId = useId()
  if (groups.length === 0) return null
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 md:gap-4"
    >
      <h2
        id={headingId}
        className="type-feature"
      >
        {`${title} (${groups.length})`}
      </h2>
      <ul className={GROUP_GRID}>
        {groups.map((group) => {
          const isRunning =
            group.membership.role === "admin" && group.membership.status === "active"
          return (
            <li key={group.id}>
              <GroupCard
                group={group}
                typeLabel={MY_GROUP_TYPE[group.type]}
                facts={isRunning ? runningFacts(group) : undefined}
                isRequestPending={group.membership.status === "pending"}
                linkTo={isRunning ? "manage" : "page"}
                titleAs="h3"
              />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
