import type { ReactNode } from "react"

import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { wasHeld } from "@/lib/occupancy"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import type { SaveEventToggleProps } from "@/features/events/components/card/SaveEventToggle"
import { isEventOver } from "@/features/events/lib/formatEvent"
import { shareNudge } from "@/features/events/lib/shareNudge"

import { AddToCalendar } from "./AddToCalendar"
import { EventCapacity } from "./EventCapacity"
import { EventDetailBand } from "./EventDetailBand"
import { EventDetailDesktop } from "./EventDetailDesktop"
import { EventDetailError } from "./EventDetailError"
import { EventDetailPhone } from "./EventDetailPhone"
import { EventDetailPhoto } from "./EventDetailPhoto"
import { EventDetailSkeleton } from "./EventDetailSkeleton"
import { EventDetailStatePage } from "./EventDetailStatePage"
import { EventFacts } from "./EventFacts"
import { EventNotFound } from "./EventNotFound"
import { EventOrganizer } from "./EventOrganizer"
import { EventParticipants } from "./EventParticipants"
import { EventPlaceMap } from "./EventPlaceMap"
import { HiddenEventNotice } from "./HiddenEventNotice"

type EventDetailViewProps = {
  event?: EventDetail
  isLoading?: boolean
  /** Unknown, deactivated or deleted (API 404): one page for all, nobody learns a deactivated one exists (#308). */
  isNotFound?: boolean
  error?: Error
  onRetry?: () => void
  /** The join / leave action (B-032): in the panel on desktop, in the bar above the navigation on a phone; the page builds it. */
  participation?: ReactNode
  /** The organizer's and the superadmin's actions in the panel, „Zopakovat akci“ (#534), „Deaktivovat“ (#308); the page builds them. */
  organizerActions?: ReactNode
  /** „Upravit akci“ beside the title in the band (N39); the page builds it. */
  editAction?: ReactNode
  /** „Zrušit akci“ alone at the bottom of the content (N39, #52); the page builds it. */
  cancelSection?: ReactNode
  /** For tests; the event is over once its end (or, without one, its start) is past it. */
  now?: Date
  /** For a group's event, the group's card and admins under „Pořádá“ (A-05g); the page builds it. */
  organizerGroup?: ReactNode
  /** The signed-in viewer, shown first as „Ty“ in „Kdo jde“ (Figma A-05c). */
  viewerId?: string | null
  /** „Zprávy od organizátora“ between „O akci“ and „Kdo jde“ (#176, Figma A-05c); the page builds it. */
  messages?: ReactNode
  /** „Uložit akci“ beside sharing (PO-07, #546), where the page offers it (`canSaveEvent`). */
  save?: SaveEventToggleProps
  /** „Nahlásit akci“ (#542): quiet, at the very bottom of the content; the page decides who gets it. */
  report?: ReactNode
  /**
   * The organizer's „Správa akce“ (#557, PO 29. 11.): the requests, the participants and the
   * ratings, in place of „Kdo jde“; only for who manages the event, the page builds it.
   */
  management?: ReactNode
  /**
   * „Podobné akce“ (#351, Figma A-05v/A-05vd): under „Pořádá“ (and the organizer's „Zrušit akci“,
   * which stays by the management), before „Nahlásit“, in the main column; the page builds it.
   */
  similar?: ReactNode
  /** The action already shares the link (the organizer's next step, #557): no second „Sdílet“. */
  isShareInAction?: boolean
}

/**
 * The event detail (Figma A-05, desktop A-05d; B-026): what, when, where, who
 * organizes it and who is coming. The dark green band holds the activity and
 * the title, and on desktop one line with when, where and how full it is; the
 * activity's photo with the date tile sits above the band on a phone and at
 * the top of the content on desktop. Then the capacity, the facts and the map:
 * desktop puts those in a panel on the right with the action; a phone keeps
 * the action in a bar above the bottom navigation, so it stays in sight (#42).
 * A cancelled event keeps its detail (shared links still work) with the
 * reason (#52).
 */
export function EventDetailView({
  event,
  isLoading,
  isNotFound,
  error,
  onRetry,
  editAction,
  now = new Date(),
  organizerGroup,
  viewerId,
  save,
  management,
  isShareInAction = false,
  ...slots
}: EventDetailViewProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  if (isNotFound || error || isLoading || !event) {
    return (
      <EventDetailStatePage isDesktop={isDesktop}>
        {isNotFound ? (
          <EventNotFound />
        ) : error ? (
          <EventDetailError onRetry={onRetry} />
        ) : (
          <EventDetailSkeleton isDesktop={isDesktop} />
        )}
      </EventDetailStatePage>
    )
  }

  const isCancelled = event.status === "cancelled"
  // only the superadmin gets a deactivated event (#308); everyone else a 404
  const isHidden = event.status === "hidden"
  const isOver = isEventOver(event, now)
  // a participant of an event short of its minimum: sharing is the next step (PO-06, #533), so
  // the share button becomes the main one — in the panel on desktop, in the bar on a phone,
  // which then drops the top bar's „Sdílet“ as the management does (#371)
  const isShareNudged = shareNudge(event, now) !== null
  // PO-05: for a plan still ahead; who goes gets it as the panel's main button
  const calendar =
    !isCancelled && !isHidden && event.startsAt > now ? (
      <AddToCalendar
        event={event}
        isProminent={event.myParticipation === "approved"}
      />
    ) : null
  const about = event.description ? (
    <section className="flex flex-col gap-2">
      <h2 className="type-card-heading">O akci</h2>
      <p className="text-body whitespace-pre-line">{event.description}</p>
    </section>
  ) : null
  // a cancelled event still shows who was coming to those who get the names (#43, #183);
  // there is just nothing to promise about names to anyone else
  // the organizer's own lists stand in for it (#557)
  const participants =
    management ??
    (isCancelled && !event.participants ? null : (
      <EventParticipants
        approvedCount={event.approvedCount}
        offAppCount={event.offAppCount}
        maxParticipants={event.maxParticipants}
        participants={event.participants}
        isWaitingForApproval={event.myParticipation === "pending"}
        viewerId={viewerId}
        isClosed={isCancelled || isOver}
        isFull={event.isFull}
        // a cancelled event never took place: no „Kdo byl“, it keeps who had signed up
        isOver={isOver && !isCancelled}
        // nor one over below its minimum, „Nekonalo se“ (QA-A036)
        isNotHeld={isOver && !isCancelled && !wasHeld(event)}
      />
    ))

  const Layout = isDesktop ? EventDetailDesktop : EventDetailPhone
  return (
    <Layout
      event={event}
      save={save}
      isShareInAction={isShareInAction}
      isShareNudged={isShareNudged}
      parts={{
        band: (
          <EventDetailBand
            event={event}
            isDesktop={isDesktop}
            isOver={isOver}
            editAction={editAction}
          />
        ),
        photo: <EventDetailPhoto event={event} />,
        hiddenNotice: isHidden ? <HiddenEventNotice event={event} /> : null,
        capacity: (
          <EventCapacity
            event={event}
            isDesktop={isDesktop}
            isOver={isOver}
          />
        ),
        facts: <EventFacts event={event} />,
        map: <EventPlaceMap event={event} />,
        calendar,
        about,
        participants,
        organizer: (
          <EventOrganizer
            event={event}
            group={organizerGroup}
          />
        ),
        messages: slots.messages,
        cancelSection: slots.cancelSection,
        similar: slots.similar,
        report: slots.report,
        participation: slots.participation,
        organizerActions: slots.organizerActions,
      }}
    />
  )
}
