import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Pencil } from "lucide-react"
import { toast } from "sonner"

import { BackLink } from "@/components/BackLink/BackLink"
import { BandButton } from "@/components/PageBand/BandButton"
import { SubBar } from "@/components/PageBand/SubBar"
import { Seo } from "@/components/Seo"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import {
  groupMembersQueryOptions,
  groupQueryOptions,
} from "@/features/groups/api/groupsQueryOptions"
import { CatalogState } from "@/features/groups/components/form/CatalogState"
import { AdminOnlyNotice } from "@/features/groups/components/management/AdminOnlyNotice"
import { GroupManagement } from "@/features/groups/components/management/GroupManagement"
import { GroupBand } from "@/features/groups/components/profile/GroupBand"
import { GroupBandFacts } from "@/features/groups/components/profile/GroupBandFacts"
import { InactiveGroupNotice } from "@/features/groups/components/profile/InactiveGroupNotice"
import { useOpenSavedGroup } from "@/features/groups/hooks/useOpenSavedGroup"

export const Route = createFileRoute("/_ProtectedPages/skupiny/$groupId/sprava")({
  component: ManageGroupPage,
})

/**
 * The admin's side of a group: its band with „Upravit skupinu“, then what `GroupManagement` offers.
 * A deactivated group is read-only, so its management is closed.
 */
function ManageGroupPage() {
  const { groupId } = Route.useParams()
  const session = useSession()
  const user = session.user
  // undefined while the session loads; a failed check counts as a visitor
  const viewerId = session.isPending ? undefined : (user?.id ?? null)
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const groupQuery = useQuery(groupQueryOptions(groupId, viewerId))
  const group = groupQuery.data
  const isGroupPending = groupQuery.isPending
  const isAdmin =
    group?.viewerMembership?.role === "admin" && group.viewerMembership.status === "active"
  const openSavedGroup = useOpenSavedGroup()
  const isManaging = group?.status === "active" && isAdmin
  // the same query as the lists below: one request, shared from the cache
  const membersQuery = useQuery({ ...groupMembersQueryOptions(groupId), enabled: isManaging })
  // one source for who is in: the members list, the group's count until it loads (review #382)
  const memberCount = membersQuery.data?.members.length ?? group?.memberCount ?? 0
  const back = {
    to: "/skupiny/$groupId",
    params: { groupId },
    fallbackLabel: "Stránka skupiny",
  } as const
  // the band's one action (N39): an outline button on desktop, its pencil alone on a phone
  const edit = (
    <BandButton
      asChild
      variant="outline"
      // a fill, so the motif's lime ring doesn't run through the label
      className="bg-hero max-md:size-11 max-md:px-0"
    >
      <Link
        to="/skupiny/$groupId/upravit"
        params={{ groupId }}
      >
        <Pencil />
        <span className="max-md:sr-only">Upravit skupinu</span>
      </Link>
    </BandButton>
  )
  const onDeactivated = () => {
    toast.success("Skupina je deaktivovaná")
    // replace, as after founding and editing (#187): „Zpět“ on the group page must not
    // lead back to the management of a group that is no longer active (#242)
    openSavedGroup(groupId)
  }

  return (
    <>
      <Seo title="Správa skupiny" />
      {/* PO 26. 11.: while loading a phone has the bar the page will have (no header jump) */}
      {isGroupPending && !isDesktop && !isManaging ? (
        <SubBar
          back={back}
          label="Správa skupiny"
          isHeading
        />
      ) : null}
      {isManaging ? (
        <>
          {isDesktop ? null : (
            <SubBar
              back={back}
              label="Správa skupiny"
            />
          )}
          <GroupBand
            group={group}
            action={edit}
            mobileAction={edit}
          >
            <GroupBandFacts
              group={group}
              memberCount={memberCount}
              isManagedByViewer
            />
          </GroupBand>
        </>
      ) : null}
      <div className={cn(PAGE, "gap-4")}>
        {isManaging || (isGroupPending && !isDesktop) ? null : <BackLink {...back} />}
        {group !== undefined && group.status !== "active" ? (
          <InactiveGroupNotice />
        ) : group && !isAdmin ? (
          <AdminOnlyNotice
            groupId={groupId}
            title="Správa skupiny"
          />
        ) : group && viewerId ? (
          <GroupManagement
            group={group}
            viewerId={viewerId}
            onDeactivated={onDeactivated}
          />
        ) : (
          <CatalogState
            queries={[groupQuery]}
            errorTitle="Skupinu se nepodařilo načíst"
          />
        )}
      </div>
    </>
  )
}
