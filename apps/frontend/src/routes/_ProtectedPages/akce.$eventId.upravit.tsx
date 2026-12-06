import { useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import { UnsavedChangesGuard } from "@/components/UnsavedChangesGuard/UnsavedChangesGuard"
import { useCatalog } from "@/hooks/useCatalog"
import { imageUrl } from "@/lib/image"
import { FORM, PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import { EventForm } from "@/features/events/components/EventForm"
import { useEventDetail } from "@/features/events/hooks/useEventDetail"
import { useLeaveEditForm } from "@/features/events/hooks/useLeaveEditForm"
import { useUpdateEvent } from "@/features/events/hooks/useUpdateEvent"
import { editFormValues } from "@/features/events/lib/editFormValues"
import { editRefusal } from "@/features/events/lib/editRefusal"
import { CatalogState } from "@/features/groups/components/CatalogState"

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
  // something typed and unsaved: leaving asks first (QA-A103)
  const [isDirty, setIsDirty] = useState(false)
  const viewerId = session.isPending ? undefined : (session.user?.id ?? null)
  const { event, isPending, isNotFound, membersOnlyGroupId, error } = useEventDetail(
    eventId,
    viewerId,
  )
  const { catalog, queries } = useCatalog()
  const updateEvent = useUpdateEvent(eventId, session.user?.id ?? "")
  // back to the detail, the organizer's management included (#557), the superadmin's too (#308)
  const leaveForm = useLeaveEditForm(eventId)

  const refusal = event ? editRefusal(event) : null

  return (
    <>
      <Seo title="Upravit akci" />
      <UnsavedChangesGuard isDirty={isDirty} />
      <PageBand
        title="Upravit akci"
        description={event?.title}
        back={{
          to: ROUTES.eventDetail,
          params: { eventId },
          fallbackLabel: "Detail akce",
          label: "Detail akce",
        }}
        isCompactOnMobile
      />
      <div className={cn(PAGE, "gap-4")}>
        <div className={FORM}>
          {isNotFound ? (
            <Alert>
              <AlertTitle>Akce není dostupná</AlertTitle>
            </Alert>
          ) : // a failed refresh in the background keeps the form and what is typed (QA-A102)
          error && !event ? (
            <Alert variant="destructive">
              <AlertTitle>Akci se nepodařilo načíst</AlertTitle>
              <AlertDescription>Zkontroluj připojení a zkus to znovu.</AlertDescription>
            </Alert>
          ) : membersOnlyGroupId ? (
            // a members-only event of a group the user isn't in
            <Alert>
              <AlertTitle>Upravit akci může jen její organizátor nebo správce skupiny.</AlertTitle>
            </Alert>
          ) : isPending || !event ? (
            <Skeleton className="h-96 w-full" />
          ) : refusal ? (
            <Alert>
              <AlertTitle>{refusal}</AlertTitle>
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
                mode="edit"
                catalog={catalog}
                approvedCount={event.approvedCount}
                initialValues={editFormValues(event)}
                initialImageSrc={event.imageKey ? imageUrl(event.imageKey) : null}
                isSubmitting={updateEvent.isPending}
                errorMessage={updateEvent.error?.message}
                onSubmit={({ activityId: _activity, approvalMode: _approval, ...changes }, image) =>
                  updateEvent.mutate(
                    { changes, image },
                    {
                      onSuccess: ({ imageError }) => {
                        if (imageError) {
                          // the rest is saved; the picked image stays in the form to try again
                          toast.error(`Změny jsou uložené, obrázek ale ne. ${imageError}`, {
                            duration: 10_000,
                          })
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
