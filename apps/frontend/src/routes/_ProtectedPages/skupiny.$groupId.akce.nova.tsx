import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Button } from "@/components/ui/button"
import { isPremiumEnabled } from "@/config/env"
import { useCatalog } from "@/hooks/useCatalog"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { apiErrorCode } from "@/lib/api-client"
import type { ImageChange } from "@/lib/image"
import { FORM, PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import type { EventInput } from "@/features/events/api/eventSchemas"
import { announcePublished } from "@/features/events/components/form/announcePublished"
import { CarriedDraftNote } from "@/features/events/components/form/CarriedDraftNote"
import { EventForm } from "@/features/events/components/form/EventForm"
import { NotifyPastPeople } from "@/features/events/components/form/NotifyPastPeople"
import { useCarriedEventDraft } from "@/features/events/hooks/useCarriedEventDraft"
import { useCreateEvent } from "@/features/events/hooks/useCreateEvent"
import { useCarriedCopyPhoto, useEventCopy } from "@/features/events/hooks/useEventCopy"
import { eventCopySearchSchema } from "@/features/events/lib/eventCopy"
import { fitCarriedDraft } from "@/features/events/lib/eventDraftCarry"
import { startVisibility } from "@/features/events/lib/startVisibility"
import { groupQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { CatalogState } from "@/features/groups/components/form/CatalogState"
import { EventOrganizerChoice } from "@/features/groups/components/form/EventOrganizerChoice"
import { AdminOnlyNotice } from "@/features/groups/components/management/AdminOnlyNotice"
import { InactiveGroupNotice } from "@/features/groups/components/profile/InactiveGroupNotice"
import { groupPageCrumbs } from "@/features/groups/lib/groupCrumbs"
import { useHasRequestEmailsOff } from "@/features/notifications/hooks/useHasRequestEmailsOff"
import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import { PlusDialog } from "@/features/premium/components/plus/PlusDialog"
import { FormToppingOffer } from "@/features/premium/components/topping/FormToppingOffer"
import { useIsMembersOnlyLocked } from "@/features/premium/hooks/useIsMembersOnlyLocked"
import { membersOnlyLeftNote } from "@/features/premium/lib/starterCopy"

export const Route = createFileRoute("/_ProtectedPages/skupiny/$groupId/akce/nova")({
  // `z`: the event „Zopakovat akci“ copies (PO-11, #534)
  validateSearch: eventCopySearchSchema,
  component: NewGroupEventPage,
})

/** After the copy's note, when a members-only event is copied and the free ones are used up. */
const COPY_MADE_PUBLIC =
  "Akce jen pro členy zdarma už máš založené, další jde s tarifem Plus. Kopie bude veřejná."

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

function useNewGroupEvent(groupId: string) {
  const session = useSession()
  const hasRequestEmailsOff = useHasRequestEmailsOff(session.user?.id)
  const user = session.user
  // undefined while the session loads; a failed check counts as a visitor
  const viewerId = session.isPending ? undefined : (user?.id ?? null)
  const { catalog, queries } = useCatalog()
  const groupQuery = useQuery(groupQueryOptions(groupId, viewerId))
  const createEvent = useCreateEvent()
  // something typed and not saved: leaving asks first, also after a failed save (QA-A038)
  const [isDirty, setIsDirty] = useState(false)
  const leaveGuard = useConfirmLeave(isDirty && !createEvent.isPending)
  const membersOnly = useIsMembersOnlyLocked(user?.id)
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
  // with the free ones used up a members-only event's copy starts public, and its note says so;
  // not when another tab took the last one: this form started members-only, its error says why
  const isCopyMadePublic =
    membersOnly.isLocked && !createEvent.isError && copy.values?.visibility === "members"

  const isReady =
    catalog &&
    group?.status === "active" &&
    isAdmin &&
    !copy.isPending &&
    !carriedPhoto.isPending &&
    !membersOnly.isPending
  const visibility = startVisibility({
    isLocked: membersOnly.isLocked,
    starterLeft: membersOnly.starterLeft,
    isPlanUnknown: membersOnly.isUnknown,
    isRecruitingPaused: Boolean(group?.recruitingPaused),
    copied: copy.values?.visibility,
  })
  // React Hook Form reads its defaults once. A plan refresh must neither change a private
  // draft to public nor spend a starter event when a user who opened the form with Plus picks members only.
  const [isPlusRequired, setIsPlusRequired] = useState<boolean>()
  if (isReady && isPlusRequired === undefined) {
    setIsPlusRequired(membersOnly.hasPlus)
  }
  const canConfirm =
    apiErrorCode(createEvent.error) === "CREDIT_SOURCE_CHANGED" &&
    membersOnly.starterLeft !== null &&
    !membersOnly.isUnknown
  return {
    user,
    catalog,
    queries,
    group,
    groupQuery,
    isAdmin,
    membersOnly,
    isCopyMadePublic,
    isReady,
    leaveGuard,
    onSwitch: (next: string | null) => carryTo(next, shouldNotifyPast),
    copy,
    fitted,
    visibility,
    submission: { createEvent, isPlusRequired, canConfirm, photoSource, notifyPastOf },
    formProps: {
      onDirtyChange: setIsDirty,
      hasRequestEmailsOff,
      isMembersOnlyLocked: membersOnly.isLocked,
      membersOnlyNote:
        membersOnly.starterLeft === null ? undefined : membersOnlyLeftNote(membersOnly.starterLeft),
      draft: fitted?.draft,
      draftRef,
      initialImageSrc: photoSource.imageSrc,
      beforeSubmit:
        pastPeople > 0 ? (
          <NotifyPastPeople
            count={pastPeople}
            isChecked={shouldNotifyPast}
            onCheckedChange={setShouldNotifyPast}
          />
        ) : null,
      isSubmitting: createEvent.isPending,
      errorMessage: canConfirm
        ? "Tarif Plus už není aktivní. Pokud akci znovu potvrdíš jen pro členy, využiješ 1 akci zdarma."
        : createEvent.error?.message,
    },
  }
}

function useGroupEventSubmit(state: ReturnType<typeof useNewGroupEvent>["submission"]) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { createEvent, isPlusRequired, canConfirm, photoSource, notifyPastOf } = state
  return async (input: EventInput, image: ImageChange) => {
    const photo = await photoSource.imageFor(image)
    // a failure is the form's error (createEvent.error)
    const created = await createEvent
      .mutateAsync({
        input:
          isPlusRequired && input.visibility === "members" && !canConfirm
            ? { ...input, requirePlusForMembersOnly: true }
            : input,
        image: photo.file,
        notifyPastOf,
      })
      .catch(() => null)
    // Refresh the balance after using a free event or learning that the plan changed.
    if (input.visibility === "members") {
      void queryClient.invalidateQueries({ queryKey: premiumKeys.all() })
    }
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
      // saved: nothing to ask about (QA-A038)
      ignoreBlocker: true,
    })
  }
}

function NewGroupEventForm({ groupId }: { groupId: string }) {
  const state = useNewGroupEvent(groupId)
  const { user, group, isAdmin, membersOnly, catalog, copy } = state
  const submit = useGroupEventSubmit(state.submission)
  return (
    <>
      <Seo title="Nová akce skupiny" />
      <ConfirmLeaveDialog
        guard={state.leaveGuard}
        description="Rozepsaná akce se ztratí."
      />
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
        breadcrumbs={groupPageCrumbs(group)}
        isCompactOnMobile
      />
      <div className={cn(PAGE, "gap-4")}>
        <div className={FORM}>
          {user && isAdmin ? (
            <EventOrganizerChoice
              viewerId={user.id}
              groupId={groupId}
              onSwitch={state.onSwitch}
            />
          ) : null}
          <CarriedDraftNote
            note={isAdmin && group?.status === "active" ? state.fitted?.note : null}
          />
          {copy.note && !membersOnly.isPending && isAdmin && group?.status === "active" ? (
            <p className="text-sm text-muted-foreground">
              {state.isCopyMadePublic ? `${copy.note} ${COPY_MADE_PUBLIC}` : copy.note}
            </p>
          ) : null}
          {group !== undefined && group.status !== "active" ? (
            <InactiveGroupNotice />
          ) : catalog && group && !isAdmin ? (
            <AdminOnlyNotice groupId={groupId} />
          ) : catalog && group && state.isReady ? (
            <EventForm
              {...state.formProps}
              // Plus in a dialog: the form stays filled in, the option unlocks once paid (PO 7. 12.)
              membersOnlyPlus={
                user && isPremiumEnabled ? (
                  <PlusDialog
                    viewerId={user.id}
                    context="membersOnly"
                    isOverForm
                    isTriggerHidden={!membersOnly.isLocked && membersOnly.starterLeft === null}
                    trigger={
                      <Button
                        type="button"
                        variant="link"
                        className="h-auto self-start p-0 text-sm font-medium underline underline-offset-4"
                      >
                        Co obsahuje Plus
                      </Button>
                    }
                    continueLabel="Zpět k akci"
                  />
                ) : undefined
              }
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
                visibility: state.visibility,
                activityId: group.activity.id,
              }}
              onSubmit={submit}
            />
          ) : (
            <CatalogState queries={[...state.queries, state.groupQuery]} />
          )}
        </div>
      </div>
    </>
  )
}
