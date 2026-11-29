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
import { EventForm } from "@/features/events/components/EventForm"
import { useCreateEvent } from "@/features/events/hooks/useCreateEvent"
import { useEventCopy } from "@/features/events/hooks/useEventCopy"
import { eventCopySearchSchema } from "@/features/events/lib/eventCopy"
import { CatalogState } from "@/features/groups/components/CatalogState"
import { EventOrganizerChoice } from "@/features/groups/components/EventOrganizerChoice"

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
  const shown = useLocality(undefined, isPending ? undefined : (user?.id ?? null))
  const shownLocality = catalog?.localities.find(({ slug }) => slug === shown.slug)
  const startLocality = shown.source === "ip" ? undefined : shownLocality
  const { z: copyId } = Route.useSearch()
  const copy = useEventCopy(copyId, isPending ? undefined : (user?.id ?? null), null)

  return (
    <>
      <Seo title="Nová akce" />
      <PageBand
        title="Nová akce"
        description={"Napiš, co, kdy a kde. Lidi se pak přidají sami."}
        back={{ to: ROUTES.events, fallbackLabel: "Akce", label: "Akce" }}
        isCompactOnMobile
      />
      <div className={cn(PAGE, "gap-4")}>
        <div className={FORM}>
          {user ? (
            <EventOrganizerChoice
              viewerId={user.id}
              groupId={null}
            />
          ) : null}
          {copy.note ? <p className="text-sm text-muted-foreground">{copy.note}</p> : null}
          {copy.groupToOpen ? (
            // a group's event the viewer still runs: copied on the group's form (PO-11, #534)
            <Navigate
              to="/skupiny/$groupId/akce/nova"
              params={{ groupId: copy.groupToOpen }}
              search={{ z: copyId }}
              replace
            />
          ) : null}
          {/* the form takes its starting values once: it waits for the locality to be known,
              and for the event it copies */}
          {catalog && shown.slug !== undefined && !copy.isPending ? (
            <EventForm
              catalog={catalog}
              initialValues={
                copy.values ?? (startLocality ? { localityId: startLocality.id } : undefined)
              }
              initialMapCenter={shownLocality}
              initialImageSrc={copy.imageSrc}
              isSubmitting={createEvent.isPending}
              errorMessage={createEvent.error?.message}
              onSubmit={async (input, image) => {
                const photo = await copy.imageFor(image)
                createEvent.mutate(
                  { input, image: photo.file },
                  {
                    onSuccess: ({ event, imageError }) => {
                      // the detail as before; the toast leads on to Moje akce › Pořádám (#188)
                      announcePublished(imageError ?? photo.error)
                      // replace: „Zpět“ from the new event goes where the user came from, not to an empty form
                      void navigate({
                        to: ROUTES.eventDetail,
                        params: { eventId: event.id },
                        replace: true,
                      })
                    },
                  },
                )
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
