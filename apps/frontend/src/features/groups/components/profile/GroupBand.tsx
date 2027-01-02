import type { ReactNode } from "react"

import { BandActivity } from "@/components/PageBand/BandActivity"
import { PageBand } from "@/components/PageBand/PageBand"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { GROUPS_CRUMBS } from "@/features/groups/lib/groupCrumbs"

import { GroupTypeIcon } from "./GroupTypeIcon"

/**
 * The band of the group's page and of its management: the type's icon stands after the name, on a
 * phone in the activity's row, where it leaves the name the whole width.
 */
export function GroupBand({
  group,
  isActivityLinked = false,
  action,
  mobileAction,
  children,
}: {
  group: GroupDetail
  /** The activity opens the groups that share it. */
  isActivityLinked?: boolean
  /** Beside the name on desktop. */
  action?: ReactNode
  /** At the end of the activity's row on a phone. */
  mobileAction?: ReactNode
  /** The facts (`GroupBandFacts`) and what follows them. */
  children: ReactNode
}) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const activity = (
    <BandActivity
      activity={group.activity}
      listOf={isActivityLinked ? "groups" : undefined}
    />
  )
  return (
    <PageBand
      variant="detail"
      breadcrumbs={GROUPS_CRUMBS}
      title={group.name}
      titleAside={
        isDesktop ? (
          <GroupTypeIcon
            group={group}
            className="-ml-2"
          />
        ) : null
      }
      eyebrow={
        isDesktop ? (
          activity
        ) : (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">{activity}</div>
            <GroupTypeIcon group={group} />
            {mobileAction}
          </div>
        )
      }
      action={isDesktop ? action : undefined}
    >
      {children}
    </PageBand>
  )
}
