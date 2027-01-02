import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { groupMembersQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { useAdminTransfer } from "@/features/groups/hooks/useAdminTransfer"

import { GroupLists } from "./GroupLists"
import { GroupQuickActions } from "./GroupQuickActions"
import { GroupSettings } from "./GroupSettings"
import { ListsSkeleton } from "./ListsSkeleton"

/**
 * Everything an admin does with the group, under its band: the everyday actions, who waits, who is
 * in, and the settings. One tree for a phone and desktop, only CSS rearranges it, so an open
 * window survives crossing 768 px (#316).
 */
export function GroupManagement({
  group,
  viewerId,
  onDeactivated,
}: {
  group: GroupDetail
  viewerId: string
  onDeactivated: () => void
}) {
  const membersQuery = useQuery(groupMembersQueryOptions(group.id))
  const members = membersQuery.data?.members
  const transfer = useAdminTransfer(group.id, members ?? [])

  return (
    <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] md:grid-rows-[auto_1fr] md:gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-x-12">
      <GroupQuickActions
        group={group}
        viewerId={viewerId}
        memberCount={members?.length ?? group.memberCount}
        className="md:col-start-2 md:row-start-1"
      />
      <div className="md:col-start-1 md:row-span-2 md:row-start-1">
        {membersQuery.error ? (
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
        ) : membersQuery.data ? (
          <GroupLists
            group={group}
            viewerId={viewerId}
            requests={membersQuery.data.requests}
            members={membersQuery.data.members}
            blocked={membersQuery.data.blocked}
            onTransfer={transfer.ask}
          />
        ) : (
          <ListsSkeleton />
        )}
      </div>
      <GroupSettings
        group={group}
        onTransfer={transfer.isPossible ? () => transfer.ask() : undefined}
        onDeactivated={onDeactivated}
        className="md:col-start-2 md:row-start-2"
      />
      {transfer.dialog}
    </div>
  )
}
