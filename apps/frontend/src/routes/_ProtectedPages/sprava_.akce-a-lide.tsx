import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Ban, Eye, Loader2, ShieldCheck } from "lucide-react"
import { toast } from "sonner"

import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Button } from "@/components/ui/button"
import { PAGE } from "@/lib/pageLayout"

import { adminKeys, isSuperadmin } from "@/features/admin/api/adminApi"
import {
  adminOpenReportsQueryOptions,
  type AdminEventDetail,
  type AdminUserDetail,
} from "@/features/admin/api/directoryApi"
import { AdminPage } from "@/features/admin/components/AdminPage"
import { DirectoryView } from "@/features/admin/components/DirectoryView"
import { useBlockUser, useUnblockUser } from "@/features/admin/hooks/useModerateUser"
import { directorySearchSchema, type DirectorySearch } from "@/features/admin/lib/directory"
import { useSession } from "@/features/auth/hooks/useSession"
import { HideEventDialog } from "@/features/events/components/HideEventDialog"
import { ReasonDialog } from "@/features/events/components/ReasonDialog"
import { useHideEvent, useUnhideEvent } from "@/features/events/hooks/useModerateEvent"

import { DismissDecision } from "./-sprava/ReportDecisions"

export const Route = createFileRoute("/_ProtectedPages/sprava_/akce-a-lide")({
  component: AdminDirectoryRoute,
  validateSearch: directorySearchSchema,
})

/**
 * Správa › Akce a lidé (#353, Adela's design approved by the PO): only for the superadmin; the API
 * refuses anyone else too. The panels' interventions come from here: the events feature has the
 * deactivation, `features/admin` the blocking.
 */
function AdminDirectoryRoute() {
  const { user } = useSession()
  const search = Route.useSearch()
  if (!user || !isSuperadmin(user)) {
    return (
      <>
        <Seo title="Správa HobbyHubu" />
        <PageBand
          variant="section"
          title="Správa HobbyHubu"
        />
        <div className={PAGE}>
          <p className="text-muted-foreground">Sem má přístup jen správce HobbyHubu.</p>
        </div>
      </>
    )
  }
  return (
    <AdminDirectory
      viewerId={user.id}
      search={search}
    />
  )
}

function AdminDirectory({ viewerId, search }: { viewerId: string; search: DirectorySearch }) {
  const openReports = useQuery(adminOpenReportsQueryOptions(viewerId))
  return (
    <>
      <Seo title="Akce a lidé · Správa HobbyHubu" />
      <AdminPage
        tab="akce-a-lide"
        description="Všechny akce, skupiny a lidé včetně deaktivovaných a zablokovaných – najdeš, otevřeš, rozhodneš."
        openReports={openReports.data}
      >
        <DirectoryView
          viewerId={viewerId}
          search={search}
          eventActions={(event) => (
            <EventActions
              event={event}
              viewerId={viewerId}
            />
          )}
          userActions={(user) => <UserActions user={user} />}
        />
      </AdminPage>
    </>
  )
}

/**
 * Deaktivovat akci, or Obnovit for a deactivated one (#308): Správa reads its lists again. With
 * open reports on a published event: Deaktivovat akci + Zamítnout, the reports' decision (#71).
 */
function EventActions({ event, viewerId }: { event: AdminEventDetail; viewerId: string }) {
  const queryClient = useQueryClient()
  const hide = useHideEvent(event.id, viewerId)
  const unhide = useUnhideEvent(event.id, viewerId)
  const refresh = () => queryClient.invalidateQueries({ queryKey: adminKeys.all() })

  if (event.status === "hidden") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Akce se vrátí do výpisu, na mapu i úvodní stránku. Nikdo o tom nedostane e-mail.
        </p>
        <Button
          variant="outline"
          className="w-fit"
          disabled={unhide.isPending}
          onClick={() =>
            unhide.mutate(undefined, {
              onSuccess: () => toast.success("Akce je zase zveřejněná."),
              onError: (error) => toast.error(error.message),
              onSettled: () => void refresh(),
            })
          }
        >
          {unhide.isPending ? <Loader2 className="animate-spin" /> : <Eye />}
          Obnovit akci
        </Button>
      </div>
    )
  }
  const hideDialog = (
    <HideEventDialog
      isMainAction
      isPending={hide.isPending}
      onHide={(reason) =>
        hide.mutateAsync(reason).then(
          async () => {
            toast.success(
              event.reports.length > 0
                ? "Akce je deaktivovaná a nahlášení vyřízená."
                : "Akce je deaktivovaná.",
            )
            await refresh()
          },
          (error: Error) => {
            toast.error(error.message)
            throw error
          },
        )
      }
    />
  )
  if (event.reports.length > 0) {
    return (
      <div className="flex flex-wrap gap-2">
        {hideDialog}
        <DismissDecision
          target={{ targetType: "event", targetId: event.id }}
          label="Zamítnout"
        />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        Akce zmizí z výpisu, mapy i úvodní stránky. Organizátor dostane e-mail s důvodem. Akci jde
        kdykoli obnovit.
      </p>
      {hideDialog}
    </div>
  )
}

/**
 * Zablokovat, or Odblokovat a blocked user (PO 26. 11.), set apart at the bottom of the panel.
 * The block deactivates the upcoming events they organize (QA-A025) and resolves the open
 * reports of the profile and of those events only (review #698): groups, ratings and past
 * events stay public, so their reports stay open.
 */
function UserActions({ user }: { user: AdminUserDetail }) {
  const block = useBlockUser(user.id)
  const unblock = useUnblockUser()

  if (user.blocked) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Zase se přihlásí a profil uvidí ostatní jako dřív.
        </p>
        <Button
          variant="outline"
          className="w-fit"
          disabled={unblock.isPending}
          onClick={() =>
            unblock.mutate(user.id, {
              onSuccess: () => toast.success("Účet je odblokovaný."),
              onError: (error) => toast.error(error.message),
            })
          }
        >
          {unblock.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
          Odblokovat
        </Button>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        Odhlásí se všude a znovu se nepřihlásí. Blokaci jde vrátit.
      </p>
      <ReasonDialog
        trigger={{
          label: "Zablokovat uživatele",
          icon: <Ban />,
          variant: "ghost",
          className: "self-start text-destructive hover:text-destructive",
        }}
        title={`Zablokovat uživatele ${user.name}?`}
        description="Odhlásí se ze všech zařízení, nic nového nezaloží ani se nepřihlásí na akci a profil ostatní neuvidí. Nadcházející akce, které pořádá, se deaktivují. Blokace vyřídí otevřená nahlášení profilu a těch akcí, o skupinách, hodnoceních a proběhlých akcích rozhodneš zvlášť. Odblokovat jde tady ve Správě."
        label="Důvod zablokování *"
        placeholder="např. Opakovaně posílá spam do zpráv skupiny."
        requiredMessage="Napiš, proč uživatele blokuješ"
        submit={{ label: "Zablokovat", variant: "destructive" }}
        isPending={block.isPending}
        onSubmit={(reason) =>
          block.mutateAsync(reason).then(
            () => toast.success("Účet je zablokovaný."),
            (error: Error) => {
              toast.error(error.message)
              throw error
            },
          )
        }
      />
    </div>
  )
}
