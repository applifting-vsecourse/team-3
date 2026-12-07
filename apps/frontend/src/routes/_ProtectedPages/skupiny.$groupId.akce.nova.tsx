import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { useCatalog } from "@/hooks/useCatalog"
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
import { groupQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { AdminOnlyNotice } from "@/features/groups/components/AdminOnlyNotice"
import { CatalogState } from "@/features/groups/components/CatalogState"
import { EventOrganizerChoice } from "@/features/groups/components/EventOrganizerChoice"
import { InactiveGroupNotice } from "@/features/groups/components/InactiveGroupNotice"
import { useHasRequestEmailsOff } from "@/features/notifications/hooks/useHasRequestEmailsOff"
import { FormToppingOffer } from "@/features/premium/components/FormToppingOffer"

export const Route = createFileRoute("/_ProtectedPages/skupiny/$groupId/akce/nova")({
  // `z`: the event „Zopakovat akci“ copies (PO-11, #534)
  validateSearch: eventCopySearchSchema,
  component: NewGroupEventPage,
})

/**
 * Figma D-01g, D-01gd (B-055): the event form for a group, opened from the
 * group's page by one of its admins. The activity and the locality start as
 * the group's; the API refuses anyone but an admin as well.
 */
function NewGroupEventPage() {
  const { groupId } = Route.useParams()
  // another group's form is another form: it reads its own carried draft (QA-11)
  return (
    <NewGroupEventForm
      key={groupId}
      groupId={groupId}
    />
  )
}

function NewGroupEventForm({ groupId }: { groupId: string }) {
  const navigate = useNavigate()
  const session = useSession()
  const hasRequestEmailsOff = useHasRequestEmailsOff(session.user?.id)
  const user = session.user
  // undefined while the session loads; a failed check counts as a visitor
  const viewerId = session.isPending ? undefined : (user?.id ?? null)
  const { catalog, queries } = useCatalog()
  const groupQuery = useQuery(groupQueryOptions(groupId, viewerId))
  const createEvent = useCreateEvent()
  const group = groupQuery.data
  const isAdmin =
    group?.viewerMembership?.role === "admin" && group.viewerMembership.status === "active"
  // QA-11: what was typed in the other form before „Pořádá“ switched to this group
  const { z: copyId } = Route.useSearch()
  const { draftRef, carried, carriedCopyId, shouldNotifyPastCarried, carryTo } =
    useCarriedEventDraft(groupId, copyId)
  const fitted =
    carried && group
      ? fitCarriedDraft(carried, { activityId: group.activity.id, localityId: group.locality.id })
      : undefined

  const copy = useEventCopy(copyId, viewerId, groupId)
  // a copy's draft carried over by „Pořádá“: its photo comes along (#521 × #534), and so does
  // „Dát vědět lidem z minula“ (QA-A062)
  const carriedPhoto = useCarriedCopyPhoto(copyId ? undefined : carriedCopyId, viewerId)
  const photoSource = copyId ? copy : carriedPhoto
  // QA-A062: on by default, the copied event's people hear of the new one; a carried draft keeps
  // the choice made on the previous form
  const [shouldNotifyPast, setShouldNotifyPast] = useState(shouldNotifyPastCarried ?? true)
  const pastOf = copyId ?? carriedCopyId
  const pastPeople = copyId ? copy.pastPeople : carriedPhoto.pastPeople
  const notifyPastOf = pastOf && pastPeople > 0 && shouldNotifyPast ? pastOf : undefined

  return (
    <>
      <Seo title="Nová akce skupiny" />
      {/* the same band as the other forms (Figma D-01g, #469): one bar on a phone */}
      <PageBand
        title="Nová akce skupiny"
        description={group ? `Pořádá ji skupina ${group.name}.` : " "}
        back={{
          to: "/skupiny/$groupId",
          params: { groupId },
          fallbackLabel: "Skupina",
          label: "Skupina",
        }}
        isCompactOnMobile
      />
      <div className={cn(PAGE, "gap-4")}>
        <div className={FORM}>
          {user && isAdmin ? (
            <EventOrganizerChoice
              viewerId={user.id}
              groupId={groupId}
              onSwitch={(next) => carryTo(next, shouldNotifyPast)}
            />
          ) : null}
          <CarriedDraftNote note={isAdmin && group?.status === "active" ? fitted?.note : null} />
          {copy.note && isAdmin && group?.status === "active" ? (
            <p className="text-sm text-muted-foreground">{copy.note}</p>
          ) : null}
          {group !== undefined && group.status !== "active" ? (
            <InactiveGroupNotice />
          ) : catalog && group && !isAdmin ? (
            <AdminOnlyNotice groupId={groupId} />
          ) : catalog && group && !copy.isPending && !carriedPhoto.isPending ? (
            <EventForm
              hasRequestEmailsOff={hasRequestEmailsOff}
              catalog={catalog}
              offer={user ? <FormToppingOffer viewerId={user.id} /> : undefined}
              group={{
                id: group.id,
                name: group.name,
                recruitingPaused: group.recruitingPaused,
              }}
              // „Pořádá“ is the choice above (#438), not a second row in the form
              hasOrganizerChoice={Boolean(user)}
              // a copy keeps its place; the activity is always the group's (PO-11, #534)
              initialValues={{
                localityId: group.locality.id,
                ...copy.values,
                // while recruiting is paused even a copy starts members-only (#606)
                ...(group.recruitingPaused ? { visibility: "members" as const } : {}),
                activityId: group.activity.id,
              }}
              draft={fitted?.draft}
              draftRef={draftRef}
              initialImageSrc={photoSource.imageSrc}
              beforeSubmit={
                pastPeople > 0 ? (
                  <NotifyPastPeople
                    count={pastPeople}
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
                // replace: „Zpět“ from the new event goes back to the group, not to an empty form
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
            <CatalogState queries={[...queries, groupQuery]} />
          )}
        </div>
      </div>
    </>
  )
}
