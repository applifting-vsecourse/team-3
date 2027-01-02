import { useEffect, useId, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useLocation } from "@tanstack/react-router"
import { toast } from "sonner"

import { ManagementSteps } from "@/components/ManagementSteps/ManagementSteps"
import { ManagementTabs, openManagementTab } from "@/components/ManagementTabs/ManagementTabs"
import { Button } from "@/components/ui/button"
import { personLabel } from "@/lib/person"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { eventMessagesQueryOptions } from "@/features/events/api/eventsQueryOptions"
import {
  eventDetailPath,
  ShareEventButton,
} from "@/features/events/components/detail/ShareEventButton"
import { useDecideRequest, useRemoveParticipant } from "@/features/events/hooks/useDecideRequest"
import { useEventParticipants } from "@/features/events/hooks/useEventParticipants"
import { canWriteToParticipants, messageRecipientCount } from "@/features/events/lib/eventMessages"
import { isEventOver } from "@/features/events/lib/formatEvent"
import {
  eventEmptySteps,
  MANAGEMENT_ANCHORS,
  organizerStep,
  showsRequests,
  type OrganizerStep,
} from "@/features/events/lib/manageEvent"

import { ManagedParticipants } from "./ManagedParticipants"
import { ManagedRatings } from "./ManagedRatings"
import { ManagedRequests } from "./ManagedRequests"
import type { ReceivedRating } from "./ReceivedRatings"
import { SendEventMessageButton } from "./SendEventMessageButton"

export type EventManagementState = {
  /** The viewer manages the event: its organizer or, for a group's event, a group admin (B-055). */
  isManaging: boolean
  participants: ReturnType<typeof useEventParticipants>
  /** Who would get a message, the organizer left out; undefined while the lists load. */
  recipientCount: number | undefined
  canWrite: boolean
  /** The one primary action of the organizer's detail, by the event's state (#371, #557). */
  step: OrganizerStep | null
  /** Requests that can still be decided waited when the page opened: on a phone they come right under the capacity. */
  isFirst: boolean
}

/**
 * What the organizer's part of the detail needs (#557): the lists of the old management page
 * (#43, #53) and the next step built from them. Asked only by who manages the event — the API
 * answers anyone else 403.
 */
export function useEventManagement(
  eventId: string,
  event: EventDetail | undefined,
  viewerId: string | null | undefined,
  now: Date = new Date(),
): EventManagementState {
  // a deactivated event is the superadmin's to look at, nobody manages it (#308)
  const isManaging = event?.canManage === true && event.status !== "hidden" && Boolean(viewerId)
  const participants = useEventParticipants(
    eventId,
    viewerId,
    isManaging,
    event !== undefined && (event.status === "cancelled" || isEventOver(event, now)),
  )
  const canWrite = event !== undefined && canWriteToParticipants(event, viewerId)
  // the same query as the messages on the detail: with today's limit used up, writing isn't
  // the next step, its dialog could only refuse (QA-A181)
  const messages = useQuery(
    eventMessagesQueryOptions(eventId, viewerId, { isEnabled: isManaging && canWrite }),
  )
  const canWriteToday = canWrite && messages.data?.remainingToday !== 0
  const recipientCount =
    event && isManaging
      ? messageRecipientCount(participants.participants, event.organizer.id)
      : undefined
  const step =
    event && isManaging
      ? organizerStep(event, participants.requests?.length, recipientCount, canWriteToday, now)
      : null
  // decided once, when the lists arrive: the section doesn't jump under the finger when the last
  // request is decided, nor under the eyes when a new one comes
  const [opened, setOpened] = useState<{ eventId: string; isFirst: boolean }>()
  if (event && participants.requests && opened?.eventId !== eventId) {
    setOpened({ eventId, isFirst: step?.action === "requests" })
  }
  const isFirst = opened?.eventId === eventId && opened.isFirst
  return { isManaging, participants, recipientCount, canWrite, step, isFirst }
}

/**
 * The organizer's primary action on the detail (#557), where anyone else has „Přijdu“: in the
 * desktop panel and the phone's bar above the navigation. Waiting requests lead down to them,
 * otherwise the management's next step — share the link, or write to who is coming (#371).
 * `isQuiet`: outlined beside „Promovat akci“, the one prominent button then.
 */
// flex-auto, not flex-1: beside „Přijdu“ it takes the row, in the phone bar's column (with
// „Jdu“ and „Odhlásit se“) a zero basis would squash the button to a sliver
export function OrganizerAction({
  event,
  viewerId,
  state,
  isQuiet = false,
}: {
  event: EventDetail
  viewerId: string
  state: EventManagementState
  isQuiet?: boolean
}) {
  const { step } = state
  const variant = isQuiet ? "outline" : "default"
  if (!step) return null
  if (step.action === "requests") {
    const count = state.participants.requests?.length ?? 0
    return (
      <Button
        variant={variant}
        size="lg"
        className="flex-auto"
        onClick={() => openManagementTab("requests", MANAGEMENT_ANCHORS.requests)}
      >
        Vyřídit žádosti ({count})
      </Button>
    )
  }
  if (step.action === "share") {
    return (
      <ShareEventButton
        event={event}
        label="Sdílet odkaz"
        variant={variant}
        className="flex-auto"
      />
    )
  }
  return (
    <SendEventMessageButton
      eventId={event.id}
      viewerId={viewerId}
      recipientCount={state.recipientCount}
      variant={variant}
      className="flex-auto"
    />
  )
}

type EventManagementProps = {
  event: EventDetail
  viewerId: string
  state: EventManagementState
  /** The offer to promote already says how many are missing and what helps: not said twice. */
  isShareStepHidden?: boolean
  /** For tests. */
  now?: Date
  /** „Nahlásit“ beside a participant's comment in „Jak akci hodnotili“ (#67), from the page. */
  renderRatingReport?: (rating: ReceivedRating) => ReactNode
}

/**
 * The organizer's part of the event detail (#557, PO 29. 11.: no separate „Správa akce“, one
 * click less). It takes the place of „Kdo jde“ and holds what the management page had (Figma
 * D-03, #371): the next step in a sentence, the requests and the participants — tabs on a
 * phone, one under the other on desktop — „Jak to půjde dál“ while nobody is in, and the
 * ratings after the event. A section of the page, never a card in a card (DESIGN.md › Layout).
 * Old links land here by their anchor: `#sprava`, `#zadosti`, `#ucastnici`, `#hodnoceni`.
 */
export function EventManagement({
  event,
  viewerId,
  state,
  isShareStepHidden = false,
  now = new Date(),
  renderRatingReport,
}: EventManagementProps) {
  const headingId = useId()
  const hash = useLocation({ select: (location) => location.hash })
  const { participants, recipientCount, step } = state
  const decide = useDecideRequest(event.id, viewerId)
  const remove = useRemoveParticipant(event.id, viewerId)
  // the API's 409 says why, in Czech (e.g. „Akce je plná.“)
  const showError = (error: Error) => {
    toast.error(error.message)
    throw error
  }

  // the page arrives before the lists: the browser's own jump to the anchor found nothing yet
  useEffect(() => {
    if (!(Object.values(MANAGEMENT_ANCHORS) as string[]).includes(hash)) return
    document.getElementById(hash)?.scrollIntoView({ block: "start" })
  }, [hash])

  // nothing waiting but people coming: the participants, not an empty „Žádosti (0)“ (QA-A287);
  // decided once the lists are here, so deciding the last request doesn't switch the tab
  const [opensOn, setOpensOn] = useState<"requests" | "participants">()
  if (!opensOn && participants.requests && participants.participants) {
    setOpensOn(
      participants.requests.length === 0 && participants.participants.length > 0
        ? "participants"
        : "requests",
    )
  }

  const isCancelled = event.status === "cancelled"
  const canShare = event.status === "published" && event.startsAt > now
  // nobody coming and nothing waiting: the link and what comes next (D-03d – nikdo nejde, #371);
  // the organizer may have a place at their own event (Q12), nobody else counts here
  const isNobodyYet =
    canShare &&
    recipientCount === 0 &&
    (!showsRequests(event) || participants.requests?.length === 0)
  const participantList = (isHeadingHiddenOnPhone: boolean) => (
    <div
      id={MANAGEMENT_ANCHORS.participants}
      className="scroll-mt-16"
    >
      <ManagedParticipants
        participants={participants.participants}
        error={participants.error}
        onRetry={participants.retry}
        isHeadingHiddenOnPhone={isHeadingHiddenOnPhone}
        isCancelled={isCancelled}
        keptIds={[event.organizer.id, viewerId]}
        organizerId={event.organizer.id}
        isRemoving={remove.isPending}
        onRemove={
          event.status === "published" && event.startsAt > now
            ? (participant) =>
                remove
                  .mutateAsync(participant.id)
                  .then(
                    () => toast.success(`Odebráno z akce: ${personLabel(participant)}`),
                    showError,
                  )
            : undefined
        }
      />
    </div>
  )

  return (
    <section
      id={MANAGEMENT_ANCHORS.section}
      aria-labelledby={headingId}
      className="flex scroll-mt-16 flex-col gap-6 pt-4"
    >
      <div className="flex flex-col gap-1">
        <h2
          id={headingId}
          className="type-card-heading"
        >
          Správa akce
        </h2>
        <p className="text-sm text-muted-foreground">
          {event.group
            ? "Jen pro pořadatele: tuhle část vidíš ty a další správci skupiny, ostatní ne."
            : "Jen pro pořadatele: tuhle část vidíš jen ty, ostatní ne."}
        </p>
      </div>
      {step && !(isShareStepHidden && step.action === "share") ? <p>{step.text}</p> : null}
      {showsRequests(event) ? (
        <ManagementTabs
          // a link to a list opens its tab on a phone, also when the other tab is open
          defaultValue={
            hash === MANAGEMENT_ANCHORS.participants
              ? "participants"
              : hash === MANAGEMENT_ANCHORS.requests
                ? "requests"
                : opensOn
          }
          tabs={[
            {
              value: "requests",
              label: `Žádosti${tabCount(participants.requests?.length)}`,
              content: (
                <div
                  id={MANAGEMENT_ANCHORS.requests}
                  className="scroll-mt-16"
                >
                  <ManagedRequests
                    requests={participants.requests}
                    error={participants.error}
                    onRetry={participants.retry}
                    isHeadingHiddenOnPhone
                    canDecide={event.status === "published" && event.startsAt > now}
                    isFull={event.isFull}
                    eventId={event.id}
                    isDeciding={decide.isPending}
                    freeSpots={event.freeSpots}
                    onApproveMany={(selected) =>
                      decide
                        .mutateAsync({
                          userIds: selected.map(({ id }) => id),
                          decision: "approve",
                        })
                        .then(
                          () => toast.success(`Schváleno žádostí: ${selected.length}`),
                          showError,
                        )
                    }
                    onDecide={(request, decision) =>
                      decide
                        .mutateAsync({ userId: request.id, decision })
                        .then(
                          () =>
                            toast.success(
                              decision === "approve"
                                ? `Schváleno: ${personLabel(request)}`
                                : `Zamítnuto: ${personLabel(request)}`,
                            ),
                          showError,
                        )
                    }
                  />
                </div>
              ),
            },
            {
              value: "participants",
              label: `Účastníci${tabCount(participants.participants?.length)}`,
              content: participantList(true),
            },
          ]}
        />
      ) : (
        participantList(false)
      )}
      {isNobodyYet ? (
        <ManagementSteps
          steps={eventEmptySteps(event)}
          link={{
            path: eventDetailPath(event.id),
            title: event.title,
            label: "Odkaz na akci",
          }}
        />
      ) : null}
      {/* D-05 and what the participants said (B-060, #66); „Ohodnotit účastníky“ is the
          detail's action after the event */}
      <div
        id={MANAGEMENT_ANCHORS.ratings}
        className="flex scroll-mt-16 flex-col gap-6 empty:hidden"
      >
        <ManagedRatings
          event={event}
          viewerId={viewerId}
          now={now}
          hasRateLink={false}
          renderRatingReport={renderRatingReport}
        />
      </div>
    </section>
  )
}

/** A tab's count: „ (2)“, nothing while it loads. */
const tabCount = (n: number | undefined) => (n === undefined ? "" : ` (${n})`)
