import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"

import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { PAGE } from "@/lib/pageLayout"

import { isSuperadmin } from "@/features/admin/api/adminApi"
import { adminOpenReportsQueryOptions } from "@/features/admin/api/directoryApi"
import { AdminPage } from "@/features/admin/components/AdminPage"
import { AdminReports } from "@/features/admin/components/AdminReports"
import { useSession } from "@/features/auth/hooks/useSession"

export const Route = createFileRoute("/_ProtectedPages/sprava")({
  component: AdminRoute,
})

/**
 * „Správa HobbyHubu“ (PO 26. 11.) › Nahlášení: only for the superadmin; the API refuses anyone
 * else too. What is deactivated or blocked is in Akce a lidé (#353), under its chips.
 */
function AdminRoute() {
  const { user } = useSession()
  return (
    <>
      <Seo title="Správa HobbyHubu" />
      {user && isSuperadmin(user) ? (
        <AdminReportsPage viewerId={user.id} />
      ) : (
        <>
          <PageBand
            variant="section"
            title="Správa HobbyHubu"
            hasCornerMotif={false}
          />
          <div className={PAGE}>
            <p className="text-muted-foreground">Sem má přístup jen správce HobbyHubu.</p>
          </div>
        </>
      )}
    </>
  )
}

function AdminReportsPage({ viewerId }: { viewerId: string }) {
  const openReports = useQuery(adminOpenReportsQueryOptions(viewerId))
  return (
    <AdminPage
      tab="nahlaseni"
      description="Co lidé nahlásili, nejstarší nahoře. Deaktivované akce a zablokované účty najdeš v Akce a lidé."
      openReports={openReports.data}
      className="gap-10"
    >
      <AdminReports viewerId={viewerId} />
    </AdminPage>
  )
}
