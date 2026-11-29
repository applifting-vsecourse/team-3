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
import { EventForm } from "@/features/events/components/EventForm"
import { useCarriedEventDraft } from "@/features/events/hooks/useCarriedEventDraft"
import { useCreateEvent } from "@/features/events/hooks/useCreateEvent"
import { fitCarriedDraft } from "@/features/events/lib/eventDraftCarry"
import { groupQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { AdminOnlyNotice } from "@/features/groups/components/AdminOnlyNotice"
import { CatalogState } from "@/features/groups/components/CatalogState"
import { EventOrganizerChoice } from "@/features/groups/components/EventOrganizerChoice"
import { InactiveGroupNotice } from "@/features/groups/components/InactiveGroupNotice"

export const Route = createFileRoute("/_ProtectedPages/skupiny/$groupId/akce/nova")({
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
  const { draftRef, carried, carryTo } = useCarriedEventDraft(groupId)
  const fitted =
    carried && group
      ? fitCarriedDraft(carried, { activityId: group.activity.id, localityId: group.locality.id })
      : undefined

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
              onSwitch={carryTo}
            />
          ) : null}
          {fitted?.note && isAdmin && group?.status !== "inactive" ? (
            <p
              role="status"
              className="text-sm text-muted-foreground"
            >
              {fitted.note}
            </p>
          ) : null}
          {group?.status === "inactive" ? (
            <InactiveGroupNotice />
          ) : catalog && group && !isAdmin ? (
            <AdminOnlyNotice groupId={groupId} />
          ) : catalog && group ? (
            <EventForm
              catalog={catalog}
              group={{ id: group.id, name: group.name }}
              // „Pořádá“ is the choice above (#438), not a second row in the form
              hasOrganizerChoice={Boolean(user)}
              initialValues={{ activityId: group.activity.id, localityId: group.locality.id }}
              draft={fitted?.draft}
              draftRef={draftRef}
              isSubmitting={createEvent.isPending}
              errorMessage={createEvent.error?.message}
              onSubmit={(input, image) =>
                createEvent.mutate(
                  { input, image: image.kind === "set" ? image.file : null },
                  {
                    onSuccess: ({ event, imageError }) => {
                      // the detail as before; the toast leads on to Moje akce › Pořádám (#188)
                      announcePublished(imageError)
                      // replace: „Zpět“ from the new event goes back to the group, not to an empty form
                      void navigate({
                        to: ROUTES.eventDetail,
                        params: { eventId: event.id },
                        replace: true,
                      })
                    },
                  },
                )
              }
            />
          ) : (
            <CatalogState queries={[...queries, groupQuery]} />
          )}
        </div>
      </div>
    </>
  )
}
