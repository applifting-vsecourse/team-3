import { useState } from "react"
import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { useCatalog } from "@/hooks/useCatalog"
import { useLocality } from "@/hooks/useLocality"
import { FORM, PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import { announcePublished } from "@/features/events/components/announcePublished"
import { CarriedDraftNote } from "@/features/events/components/CarriedDraftNote"
import { EventForm } from "@/features/events/components/EventForm"
import { NotifyPastPeople } from "@/features/events/components/NotifyPastPeople"
import { useCarriedEventDraft } from "@/features/events/hooks/useCarriedEventDraft"
import { useCreateEvent } from "@/features/events/hooks/useCreateEvent"
import { useCarriedCopyPhoto, useEventCopy } from "@/features/events/hooks/useEventCopy"
import { eventCopySearchSchema } from "@/features/events/lib/eventCopy"
import { fitCarriedDraft } from "@/features/events/lib/eventDraftCarry"
import { CatalogState } from "@/features/groups/components/CatalogState"
import { EventOrganizerChoice } from "@/features/groups/components/EventOrganizerChoice"
import { useHasRequestEmailsOff } from "@/features/notifications/hooks/useHasRequestEmailsOff"
import { FormToppingOffer } from "@/features/premium/components/FormToppingOffer"

export const Route = createFileRoute("/_ProtectedPages/akce/nova")({
  // `z`: the event „Zopakovat akci“ copies (PO-11, #534)
  validateSearch: eventCopySearchSchema,
  component: NewEventPage,
})

/**
 * Figma D-01, D-01d (B-022). Only for a signed-in user (the protected layout sends
 * visitors to the login), who is verified: an unverified e-mail can't sign in
 * (#236). An old session gets the API's 403 as the form's error.
 */
function NewEventPage() {
  const navigate = useNavigate()
  const { catalog, queries } = useCatalog()
  const createEvent = useCreateEvent()
  // the locality the lists show, picked on /akce or the profile's home: the form starts there (QA-16);
  // a guess from the IP is often off (review #496), so it only centres the map. Never written to
  // the profile
  const { user, isPending } = useSession()
  const hasRequestEmailsOff = useHasRequestEmailsOff(user?.id)
  const shown = useLocality(undefined, isPending ? undefined : (user?.id ?? null))
  const shownLocality = catalog?.localities.find(({ slug }) => slug === shown.slug)
  const startLocality = shown.source === "ip" ? undefined : shownLocality
  // QA-11: what was typed in a group's form before „Pořádá: Já“
  const { z: copyId } = Route.useSearch()
  const { draftRef, carried, carriedCopyId, carryTo } = useCarriedEventDraft(null, copyId)
  const fitted = carried ? fitCarriedDraft(carried, null) : undefined

  const viewerId = isPending ? undefined : (user?.id ?? null)
  const copy = useEventCopy(copyId, viewerId, null)
  // QA-A062: on by default, the copied event's people hear of the new one
  const [shouldNotifyPast, setShouldNotifyPast] = useState(true)
  const notifyPastOf = copyId && copy.pastPeople > 0 && shouldNotifyPast ? copyId : undefined
  // a copy's draft carried over by „Pořádá“: its photo comes along (#521 × #534)
  const carriedPhoto = useCarriedCopyPhoto(copyId ? undefined : carriedCopyId, viewerId)
  const photoSource = copyId ? copy : carriedPhoto

  if (copy.groupToOpen) {
    // a group's event the viewer still runs: copied on the group's form (PO-11, #534), with
    // nothing of this page shown before
    return (
      <Navigate
        to="/skupiny/$groupId/akce/nova"
        params={{ groupId: copy.groupToOpen }}
        search={{ z: copyId }}
        replace
      />
    )
  }

  return (
    <>
      <Seo title="Nová akce" />
      <PageBand
        title="Nová akce"
        description={"Napiš, co, kdy a kde. Lidi se pak přidají sami."}
        back={{ to: ROUTES.events, fallbackLabel: "Akce", label: "Akce" }}
        // creating an event starts from Moje (navSection, Figma D-01d)
        breadcrumbs={[{ label: "Moje", to: ROUTES.myEvents }]}
        isCompactOnMobile
      />
      <div className={cn(PAGE, "gap-4")}>
        <div className={FORM}>
          {user ? (
            <EventOrganizerChoice
              viewerId={user.id}
              groupId={null}
              onSwitch={carryTo}
            />
          ) : null}
          <CarriedDraftNote note={fitted?.note} />
          {copy.note ? <p className="text-sm text-muted-foreground">{copy.note}</p> : null}
          {/* the form takes its starting values once: it waits for the locality to be known,
              and for the event it copies */}
          {catalog && shown.slug !== undefined && !copy.isPending && !carriedPhoto.isPending ? (
            <EventForm
              hasRequestEmailsOff={hasRequestEmailsOff}
              catalog={catalog}
              offer={user ? <FormToppingOffer viewerId={user.id} /> : undefined}
              initialValues={
                copy.values ?? (startLocality ? { localityId: startLocality.id } : undefined)
              }
              initialMapCenter={shownLocality}
              draft={fitted?.draft}
              draftRef={draftRef}
              initialImageSrc={photoSource.imageSrc}
              beforeSubmit={
                copy.pastPeople > 0 ? (
                  <NotifyPastPeople
                    count={copy.pastPeople}
                    isChecked={shouldNotifyPast}
                    onCheckedChange={setShouldNotifyPast}
                  />
                ) : null
              }
              isSubmitting={createEvent.isPending}
              errorMessage={createEvent.error?.message}
              // awaited to the end, the copied photo's download too: the form stays submitting,
              // so a second click doesn't create the event twice
              onSubmit={async (input, image) => {
                const photo = await photoSource.imageFor(image)
                // a failure is the form's error (createEvent.error)
                const created = await createEvent
                  .mutateAsync({ input, image: photo.file, notifyPastOf })
                  .catch(() => null)
                if (!created) return
                // the detail with „Akce je venku“ (N26); a toast only when the image failed
                announcePublished(created.imageError ?? photo.error)
                // replace: „Zpět“ from the new event goes where the user came from, not to an empty form
                void navigate({
                  to: ROUTES.eventDetail,
                  params: { eventId: created.event.id },
                  // „Akce je venku“ (N26)
                  search: { zverejneno: 1 },
                  replace: true,
                })
              }}
            />
          ) : (
            <CatalogState queries={queries} />
          )}
        </div>
      </div>
    </>
  )
}
