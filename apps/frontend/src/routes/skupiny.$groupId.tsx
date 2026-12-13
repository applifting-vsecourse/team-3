import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useLocation } from "@tanstack/react-router"
import { RefreshCw } from "lucide-react"
import { z } from "zod"

import { AppHeader } from "@/app/AppHeader"
import { ROUTES } from "@/app/routes"
import { BackLink } from "@/components/BackLink/BackLink"
import { SubBar } from "@/components/PageBand/SubBar"
import { Seo } from "@/components/Seo"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { HTTPError } from "@/lib/api-client"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import { redirectFrom } from "@/features/auth/lib/redirect"
import { GroupEvents } from "@/features/events/components/list/GroupEvents"
import { groupQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { GroupAnnouncements } from "@/features/groups/components/profile/GroupAnnouncements"
import { GroupProfile, GROUPS_BACK } from "@/features/groups/components/profile/GroupProfile"
import { SimilarGroups } from "@/features/groups/components/list/SimilarGroups"
import { ReportDialog } from "@/features/reports/components/ReportDialog"
import { canReportGroup } from "@/features/reports/lib/canReport"

export const Route = createFileRoute("/skupiny/$groupId")({
  // `pozvanka`: the code of an admin's invite link (#352), for a visitor on the way to join
  validateSearch: z.object({
    pozvanka: z.string().optional().catch(undefined),
  }),
  component: GroupPage,
})

/** Figma A-08, A-08d, A-08e. Public: visitors see the page without an account. */
function GroupPage() {
  const { groupId } = Route.useParams()
  const { pozvanka: inviteCode } = Route.useSearch()
  const session = useSession()
  const user = session.user
  // undefined while the session loads; a failed check counts as a visitor
  const viewerId = session.isPending ? undefined : (user?.id ?? null)
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const groupQuery = useQuery(groupQueryOptions(groupId, viewerId))
  const location = useLocation()
  const group = groupQuery.data
  // announcements are for active members and admins only; only an admin of an active group sends them (#194)
  const isMember = group?.viewerMembership?.status === "active"
  const isNotFound =
    groupQuery.error instanceof HTTPError && groupQuery.error.response.status === 404

  return (
    <>
      <Seo
        title={group?.name ?? (isNotFound ? "Skupina nenalezena" : "Skupina")}
        // a group that isn't there is no page for search results (QA-A431, soft 404)
        isNoIndex={isNotFound}
      />
      <AppHeader />
      <main className="flex-1">
        {group ? (
          <GroupProfile
            group={group}
            isSignedIn={Boolean(user)}
            signInFrom={redirectFrom(location)}
            inviteCode={inviteCode}
            announcements={
              isMember && viewerId ? (
                <GroupAnnouncements
                  groupId={groupId}
                  viewerId={viewerId}
                  canSend={group.viewerMembership?.role === "admin" && group.status === "active"}
                />
              ) : null
            }
            report={
              // #67: signed in, not its admin, not a deactivated group
              canReportGroup(group, user) ? (
                <ReportDialog
                  targetType="group"
                  targetId={group.id}
                  label="Nahlásit skupinu"
                />
              ) : null
            }
            similar={
              // #361: not before the session is known: each card carries the viewer's membership
              viewerId !== undefined ? (
                <SimilarGroups
                  groupId={groupId}
                  viewerId={viewerId}
                />
              ) : undefined
            }
            events={
              <GroupEvents
                groupId={groupId}
                viewerId={viewerId}
                membership={group.viewerMembership?.status ?? null}
              />
            }
          />
        ) : (
          // before there is a band: the column with the way back; while loading or when it fails
          // a phone has the bar the group's page will have, so the header doesn't jump away
          // (PO 26. 11., review #448)
          <>
            {isDesktop ? null : (
              <SubBar
                back={GROUPS_BACK}
                label="Skupina"
              />
            )}
            <div className={cn(PAGE, "gap-4")}>
              {isDesktop ? <BackLink {...GROUPS_BACK} /> : null}
              {groupQuery.error ? (
                <GroupError
                  isNotFound={isNotFound}
                  onRetry={() => void groupQuery.refetch()}
                />
              ) : (
                <div
                  className="flex flex-col gap-6"
                  aria-busy
                  aria-label="Načítám skupinu"
                >
                  <h1 className="sr-only">Skupina</h1>
                  <Skeleton className="size-16 rounded-lg" />
                  <Skeleton className="h-9 w-3/4" />
                  <Skeleton className="h-32 w-full" />
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </>
  )
}

function GroupError({ isNotFound, onRetry }: { isNotFound: boolean; onRetry: () => void }) {
  if (isNotFound) {
    // same as „Akce nenalezena“ on the event detail
    return (
      <section className="flex flex-col items-center gap-3 py-16 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Skupina nenalezena</h1>
        <p className="text-muted-foreground">Odkaz je neplatný, nebo skupina neexistuje.</p>
        <Button
          asChild
          className="mt-3"
        >
          <Link to={ROUTES.groups}>Prohlédnout skupiny</Link>
        </Button>
      </section>
    )
  }
  return (
    <>
      <h1 className="sr-only">Skupina</h1>
      <Alert variant="destructive">
        <AlertTitle>Skupinu se nepodařilo načíst</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-3">
          <span>Zkontroluj připojení a zkus to znovu.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
          >
            <RefreshCw className="size-4" />
            Zkusit znovu
          </Button>
        </AlertDescription>
      </Alert>
    </>
  )
}
