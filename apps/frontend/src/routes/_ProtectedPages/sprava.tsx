import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { PAGE } from "@/lib/pageLayout"
import { DismissSelectedDecision } from "@/routes/_ProtectedPages/-sprava/DismissSelectedDecision"
import { ReportDecisions } from "@/routes/_ProtectedPages/-sprava/ReportDecisions"

import { isSuperadmin } from "@/features/admin/api/adminApi"
import { adminOpenReportsQueryOptions } from "@/features/admin/api/directoryApi"
import { reportQueueQueryOptions } from "@/features/admin/api/reportQueueApi"
import { ReportQueue } from "@/features/admin/components/reports/ReportQueue"
import {
  bandLine,
  queueParams,
  reportQueueSearchSchema,
  type ReportQueueSearch,
} from "@/features/admin/lib/reportQueue"
import { useSession } from "@/features/auth/hooks/useSession"

import { AdminPage } from "./-sprava/AdminPage"

export const Route = createFileRoute("/_ProtectedPages/sprava")({
  component: AdminRoute,
  validateSearch: reportQueueSearchSchema,
})

/**
 * „Správa HobbyHubu“ › Nahlášení (#71, Adela's design approved by the PO): only for the
 * superadmin; the API refuses anyone else too. The decisions come from here: the events feature
 * has the deactivation and the reason dialog, `features/admin` the rest.
 */
function AdminRoute() {
  const { user } = useSession()
  const search = Route.useSearch()
  return (
    <>
      <Seo title="Správa HobbyHubu" />
      {user && isSuperadmin(user) ? (
        <AdminReportsPage
          viewerId={user.id}
          search={search}
        />
      ) : (
        <>
          <PageBand
            variant="section"
            title="Správa HobbyHubu"
            hasCornerMotif={false}
          />
          <div className={PAGE}>
            {/* with a next step (DESIGN.md › Copy, QA-A121) */}
            <p className="text-muted-foreground">
              Sem má přístup jen správce HobbyHubu.{" "}
              <Link
                to={ROUTES.events}
                className="text-foreground underline underline-offset-4"
              >
                Pokračuj na akce
              </Link>
              .
            </p>
          </div>
        </>
      )}
    </>
  )
}

function AdminReportsPage({ viewerId, search }: { viewerId: string; search: ReportQueueSearch }) {
  const openReports = useQuery(adminOpenReportsQueryOptions(viewerId))
  // the band counts the open ones of every type; the queue's own query has them
  const queue = useQuery(reportQueueQueryOptions(viewerId, queueParams(search)))
  return (
    <AdminPage
      tab="nahlaseni"
      description={
        search.stav === "historie"
          ? "Každý zásah: kdo, kdy, proč a jestli platí."
          : queue.data
            ? bandLine(queue.data.open, new Date())
            : "Co lidé nahlásili."
      }
      openReports={openReports.data}
    >
      <ReportQueue
        viewerId={viewerId}
        search={search}
        decisions={(target) => (
          <ReportDecisions
            target={target}
            viewerId={viewerId}
          />
        )}
        dismissSelected={(picked, onDone) => (
          <DismissSelectedDecision
            picked={picked}
            onDone={onDone}
          />
        )}
      />
    </AdminPage>
  )
}
