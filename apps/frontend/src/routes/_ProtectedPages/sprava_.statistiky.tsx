import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"

import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { PAGE } from "@/lib/pageLayout"

import { isSuperadmin } from "@/features/admin/api/adminApi"
import { adminOpenReportsQueryOptions } from "@/features/admin/api/directoryApi"
import { AdminPage } from "@/features/admin/components/AdminPage"
import { StatsView } from "@/features/admin/components/StatsView"
import { useSession } from "@/features/auth/hooks/useSession"

export const Route = createFileRoute("/_ProtectedPages/sprava_/statistiky")({
  component: AdminStatsRoute,
})

/**
 * Správa › Statistiky (#353, Figma S-03, Adela's design approved by the PO): only for the
 * superadmin; the API refuses anyone else too.
 */
function AdminStatsRoute() {
  const { user } = useSession()
  if (!user || !isSuperadmin(user)) {
    return (
      <>
        <Seo title="Správa HobbyHubu" />
        <PageBand
          variant="section"
          title="Správa HobbyHubu"
          hasCornerMotif={false}
        />
        <div className={PAGE}>
          <p className="text-muted-foreground">Sem má přístup jen správce HobbyHubu.</p>
        </div>
      </>
    )
  }
  return <AdminStats viewerId={user.id} />
}

function AdminStats({ viewerId }: { viewerId: string }) {
  const openReports = useQuery(adminOpenReportsQueryOptions(viewerId))
  return (
    <>
      <Seo title="Statistiky · Správa HobbyHubu" />
      <AdminPage
        tab="statistiky"
        description="Jak HobbyHub žije a jak rychle rozhoduješ."
        openReports={openReports.data}
      >
        <StatsView viewerId={viewerId} />
      </AdminPage>
    </>
  )
}
