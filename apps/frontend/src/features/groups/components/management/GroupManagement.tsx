import { type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import { groupMembersQueryOptions } from "@/features/groups/api/groupsQueryOptions"

import { GroupLists } from "./GroupLists"

type GroupManagementProps = {
  groupId: string
  /**
   * While the admin is alone and nobody asks (Figma D-07d – jen ty, #371): what comes next,
   * under the members instead of an empty column.
   */
  aloneNextStep?: ReactNode
  /** The group paused recruiting (#606): a rejected applicant can't ask again for now. */
  isRecruitingPaused?: boolean
}

/**
 * Requests and members of a group, for its admins (Figma D-07, D-07d).
 * Any admin approves or rejects a request, with the same steps, texts and
 * confirmation as an event's requests (D-03, #304). A member can be removed
 * or blocked, an applicant blocked, each confirmed first; the blocked are
 * listed under the members and can be unblocked (#63). Tabs on a phone, both
 * lists on desktop — one tree, so an open dialog survives crossing 768 px
 * (#316).
 */
export function GroupManagement({
  groupId,
  aloneNextStep,
  isRecruitingPaused,
}: GroupManagementProps) {
  const membersQuery = useQuery(groupMembersQueryOptions(groupId))

  if (membersQuery.error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Členy a žádosti se nepodařilo načíst</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-3">
          <span>Zkontroluj připojení a zkus to znovu.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void membersQuery.refetch()}
          >
            <RefreshCw className="size-4" />
            Zkusit znovu
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  if (!membersQuery.data) {
    return (
      <div
        className="flex flex-col gap-3"
        aria-busy
        aria-label="Načítám členy a žádosti"
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="flex items-center gap-3 py-3"
          >
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <GroupLists
      groupId={groupId}
      requests={membersQuery.data.requests}
      members={membersQuery.data.members}
      blocked={membersQuery.data.blocked}
      aloneNextStep={aloneNextStep}
      isRecruitingPaused={isRecruitingPaused}
    />
  )
}
