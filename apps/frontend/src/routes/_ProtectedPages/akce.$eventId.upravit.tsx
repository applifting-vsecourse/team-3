import { useState } from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Info } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import { useCatalog } from "@/hooks/useCatalog"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { useOpenedVersion } from "@/hooks/useOpenedVersion"
import { imageUrl } from "@/lib/image"
import { FORM, PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import { EventForm } from "@/features/events/components/form/EventForm"
import { useEventDetail } from "@/features/events/hooks/useEventDetail"
import { useLeaveEditForm } from "@/features/events/hooks/useLeaveEditForm"
import { useUpdateEvent } from "@/features/events/hooks/useUpdateEvent"
import { editFormValues } from "@/features/events/lib/editFormValues"
import { editRefusal } from "@/features/events/lib/editRefusal"
import { eventPageCrumbs } from "@/features/events/lib/eventDetailNav"
import { CatalogState } from "@/features/groups/components/form/CatalogState"
import { useHasRequestEmailsOff } from "@/features/notifications/hooks/useHasRequestEmailsOff"

export const Route = createFileRoute("/_ProtectedPages/akce/$eventId/upravit")({
  component: EditEventPage,
})

/**
 * Figma D-02 (#41): the organizer edits the event with the creation form,
 * until it starts. Anyone else gets an explanation; the API answers them 403.
 */
function EditEventPage() {
  const { eventId } = Route.useParams()
  const session = useSession()
  const hasRequestEmailsOff = useHasRequestEmailsOff(session.user?.id)
  const viewerId = session.isPending ? undefined : (session.user?.id ?? null)
  const { event, isPending, isNotFound, membersOnlyGroupId, error, retry } = useEventDetail(
    eventId,
    viewerId,
  )
  const { catalog, queries } = useCatalog()
  const updateEvent = useUpdateEvent(eventId, session.user?.id ?? "")
  // something typed and not saved: leaving asks first, also after a failed save (QA-A038)
  const [isDirty, setIsDirty] = useState(false)
  const leaveGuard = useConfirmLeave(isDirty && !updateEvent.isPending)
  // back to the detail, the organizer's management included (#557), the superadmin's too (#308)
  const leaveForm = useLeaveEditForm(eventId)
  // the version the form opened with, not the refreshed one: a second „Uložit“ after a 409
  // must be refused again (review #704)
  const version = useOpenedVersion(event?.updatedAt)

  const refusal = event ? editRefusal(event) : null

  return (
    <>
      <Seo title="Upravit akci" />
      <ConfirmLeaveDialog
        guard={leaveGuard}
        description="Neuložené změny akce se ztratí."
      />
      <PageBand
        title="Upravit akci"
        description={event?.title}
        back={{
          to: ROUTES.eventDetail,
          params: { eventId },
          fallbackLabel: "Detail akce",
          label: "Detail akce",
        }}
        breadcrumbs={eventPageCrumbs(event)}
        isCompactOnMobile
      />
      <div className={cn(PAGE, "gap-4")}>
        <div className={FORM}>
          {isNotFound ? (
            <Alert variant="neutral">
              <Info aria-hidden />
              <AlertTitle>Akce není dostupná</AlertTitle>
              {/* every dead end with a next step (DESIGN.md › Copy, QA-A044) */}
              <AlertDescription>
                <Link
                  to={ROUTES.events}
                  className="font-medium underline underline-offset-4"
                >
                  Prohlédnout akce
                </Link>
              </AlertDescription>
            </Alert>
          ) : // a failed refresh in the background keeps the form and what is typed (QA-A102)
          error && !event ? (
            <CatalogState
              queries={[{ error, refetch: retry }]}
              errorTitle="Akci se nepodařilo načíst"
            />
          ) : membersOnlyGroupId ? (
            // a members-only event of a group the user isn't in
            <Alert variant="neutral">
              <Info aria-hidden />
              <AlertTitle>Upravit akci může jen její organizátor nebo správce skupiny.</AlertTitle>
              <AlertDescription>
                <BackToDetail eventId={eventId} />
              </AlertDescription>
            </Alert>
          ) : isPending || !event ? (
            <Skeleton className="h-96 w-full" />
          ) : refusal ? (
            <Alert variant="neutral">
              <Info aria-hidden />
              <AlertTitle>{refusal}</AlertTitle>
              <AlertDescription>
                <BackToDetail eventId={eventId} />
              </AlertDescription>
            </Alert>
          ) : catalog ? (
            <>
              {error ? (
                <Alert variant="destructive">
                  <AlertTitle>Akci se nepodařilo znovu načíst</AlertTitle>
                  <AlertDescription>
                    Co máš rozepsané, zůstává. Zkontroluj připojení a ulož znovu.
                  </AlertDescription>
                </Alert>
              ) : null}
              <EventForm
                onDirtyChange={setIsDirty}
                hasRequestEmailsOff={hasRequestEmailsOff}
                mode="edit"
                catalog={catalog}
                approvedCount={event.approvedCount}
                initialValues={editFormValues(event)}
                initialImageSrc={event.imageKey ? imageUrl(event.imageKey) : null}
                isSubmitting={updateEvent.isPending}
                errorMessage={updateEvent.error?.message}
                imageRefusal={updateEvent.data?.imageError ? updateEvent.data : null}
                onSubmit={({ activityId: _activity, approvalMode: _approval, ...changes }, image) =>
                  updateEvent.mutate(
                    // a save over someone else's newer change is refused, not undoing it (QA-A266)
                    { changes, image, expectedUpdatedAt: version.opened },
                    {
                      onSuccess: ({ imageError }) => {
                        // saved: the next save goes over this version
                        version.renew()
                        if (imageError) {
                          // the rest is saved; the picked image stays in the form with why at
                          // its field (QA-A196)
                          toast.error("Změny jsou uložené, obrázek ale ne.")
                          return
                        }
                        toast.success("Změny jsou uložené.")
                        // the detail reads the saved event from the cache
                        leaveForm()
                      },
                    },
                  )
                }
              />
            </>
          ) : (
            <CatalogState queries={queries} />
          )}
        </div>
      </div>
    </>
  )
}

/** The way on from a refusal: the event's detail, where its management is (#557). */
function BackToDetail({ eventId }: { eventId: string }) {
  return (
    <Link
      to={ROUTES.eventDetail}
      params={{ eventId }}
      className="font-medium underline underline-offset-4"
    >
      Zpět na detail akce
    </Link>
  )
}
