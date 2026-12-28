import { type ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { Info } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { NextEventLine } from "@/features/events/components/card/NextEventLine"
import { formatOnEventDay, isEventOver } from "@/features/events/lib/formatEvent"
import { canRateEvent, canRateParticipants, ratingOpensPhrase } from "@/features/events/lib/rating"
import { similarEventsSearch } from "@/features/events/lib/similarEvents"
import { withWaitIntent } from "@/features/events/lib/waitIntent"

import { FullEventButton } from "./FullEventButton"
import { JoinControl } from "./JoinControl"
import { MyEventsNote } from "./MyEventsNote"
import { ParticipationNote } from "./ParticipationNote"
import { ParticipationRow } from "./ParticipationRow"
import { RateLink } from "./RateLink"
import { RateParticipantsLink } from "./RateParticipantsLink"
import { SimilarEventsLink } from "./SimilarEventsLink"
import { LeaveWaitlistButton, type WaitlistActions } from "./WaitlistControl"

// Signed in means verified (#236): an unverified e-mail can't sign in, and an
// old session gets the API's 403 EMAIL_NOT_VERIFIED as the error message.
export type Viewer = { id: string }

export type ParticipationActionProps = {
  event: EventDetail
  /** null for a visitor */
  viewer: Viewer | null
  /** Login's `from`, so signing in comes back to this event. */
  signInFrom: string
  isPending: boolean
  /**
   * Resolve once the place or the request is saved, and reject when it
   * isn't: the page says why, a confirmation dialog stays open to try again.
   * A request may carry a message for the organizer (#175). Resolves with the detail as the
   * API answers, which says whether this place reached the minimum.
   */
  onJoin: (message?: string | null) => Promise<EventDetail>
  onLeave: () => Promise<unknown>
  /**
   * The organizer's primary action (#557), for who manages the event: the requests, sharing or
   * writing, by its state — the page builds it. It took the place of „Spravovat akci“: the
   * management is part of the detail now (PO 29. 11.).
   */
  organizerAction?: ReactNode
  /**
   * Waiting for a place on a full event (PO-08, #547): „Čekat na místo“ instead of a disabled
   * „Plno“ for a signed-in user who doesn't manage it. Without it a full event is just „Plno“.
   */
  waitlist?: WaitlistActions
  /**
   * A members-only event seen from outside its group: only the superadmin
   * gets one (#308), and the API refuses their join (403 MEMBERS_ONLY). The
   * way into the group stands in for joining, as for anyone outside (A-05i,
   * review #380); null while the group loads. Undefined for everyone else.
   */
  outsideGroup?: ReactNode
  /**
   * The stars the viewer gave this event (#528): rated, the rating page's link says so and
   * steps back to a secondary button; null when not rated. Undefined while it loads: no link
   * yet, so a rated event doesn't flash „Ohodnotit akci“ first.
   */
  myEventStars: number | null | undefined
  /** For tests; the event has started once `startsAt` is past it. */
  now?: Date
}

/**
 * The one action of the event detail (B-032, Figma A-05 · Stavy): „Přijdu“
 * → „Máš místo“ right after joining, later „Jdu“ (#422), + „Odhlásit se“, „Plno“ with similar events nearby, the
 * sign-in for a visitor, and for the organizer their next step (#557) with „Přijdu“
 * beside it. An event with approval takes a request instead (A-05a, #53),
 * confirmed in a dialog with an optional message for the organizer (#175); a
 * rejected one points to similar events, as a full one does — neither is a
 * dead end (UX audit U2).
 */
export function ParticipationAction({
  event,
  viewer,
  signInFrom,
  isPending,
  onJoin,
  onLeave,
  waitlist,
  outsideGroup,
  myEventStars,
  organizerAction,
  now = new Date(),
}: ParticipationActionProps) {
  const isOrganizer = viewer !== null && event.organizer.id === viewer.id
  // the group's admins manage its events too (B-055); a cancelled or started event has no next
  // step (#183), who was coming is in the detail's „Správa akce“ (#557)
  const manage = event.canManage && organizerAction ? organizerAction : null

  if (event.status === "cancelled") {
    return manage ? <ParticipationRow>{manage}</ParticipationRow> : null
  }
  // the superadmin's view of a deactivated event (#308): nobody joins it, the API says 404
  if (event.status === "hidden") return null
  if (isEventOver(event, now)) {
    // Figma A-05 · Stavy › Proběhlá akce; an event whose minimum never came didn't take place
    const day = formatOnEventDay(event.startsAt)
    const hasHappened = event.missingToMin === 0
    // who had a place rates the event and its organizer (Figma C-03, #66) – by the API's own
    // rules, so the button never leads to a page that refuses (review #315): not after the window
    const canRate = canRateEvent(event, viewer?.id ?? null, now)
    // PO 26. 11.: the organizer rates the participants from the detail too, as a participant
    // rates the event here — not only from the management
    const canRateOthers = canRateParticipants(event, viewer?.id ?? null, now)
    return (
      <ParticipationRow>
        {canRateOthers ? <RateParticipantsLink eventId={event.id} /> : null}
        {manage}
        {canRate && myEventStars !== undefined ? (
          <RateLink
            eventId={event.id}
            stars={myEventStars}
          />
        ) : null}
        <Alert variant="neutral">
          <Info />
          <AlertTitle>
            {hasHappened ? `Akce proběhla ${day}` : `Akce se ${day} nekonala`}
          </AlertTitle>
          {/* how it ended is in the panel above (Figma A-05h, #61): just the way on — first
              the next date of its group or organizer for who went to it (#548) */}
          <AlertDescription>
            <NextEventLine nextEvent={event.nextEvent} />
            <Link
              to={ROUTES.events}
              search={similarEventsSearch(event)}
              className="font-medium underline underline-offset-4"
            >
              Podobné akce najdeš v Akcích
            </Link>
          </AlertDescription>
        </Alert>
      </ParticipationRow>
    )
  }
  if (event.startsAt <= now) {
    // PO 26. 11.: while it is on, say when and how the rating comes — for who will rate
    const willBeRated = event.missingToMin === 0
    const opens = ratingOpensPhrase(event)
    return (
      <ParticipationRow>
        {manage}
        <ParticipationNote>
          {isOrganizer && willBeRated
            ? `Akce právě probíhá. Účastníky ohodnotíš tady na detailu ${opens}.`
            : event.myParticipation === "approved"
              ? willBeRated
                ? `Akce právě probíhá a máš na ní místo. Ohodnotit ji půjde tady na detailu ${opens}.`
                : "Akce už začala. Máš na ní místo."
              : "Akce už začala."}
        </ParticipationNote>
      </ParticipationRow>
    )
  }

  if (outsideGroup !== undefined) {
    return outsideGroup === null ? null : <ParticipationRow>{outsideGroup}</ParticipationRow>
  }

  // A full event offers a visitor no place, only waiting for one, through signing in (QA-A008,
  // past PO-08's „Plno“ for a visitor); someone signed out who has a place or a request still
  // gets back to it.
  if (!viewer && event.isFull) {
    return (
      <ParticipationRow>
        {waitlist ? (
          // QA-A008: waiting is open to a visitor too, through signing in; back on the detail
          // `?cekat=1` puts them on the waitlist (Eventbrite, Meetup „Join waitlist“)
          <>
            <Button
              asChild
              variant="outline"
              size="lg"
            >
              <Link
                to={ROUTES.login}
                search={{ from: withWaitIntent(signInFrom) }}
              >
                Čekat na místo
              </Link>
            </Button>
            <ParticipationNote>Akce je plná. Až se místo uvolní, dáme ti vědět.</ParticipationNote>
          </>
        ) : (
          <FullEventButton />
        )}
        <SimilarEventsLink event={event} />
        <p className="text-sm text-muted-foreground">
          Máš na akci místo nebo žádost?{" "}
          <Link
            to={ROUTES.login}
            search={{ from: signInFrom }}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Přihlas se k účtu
          </Link>
          .
        </p>
      </ParticipationRow>
    )
  }
  if (!viewer) {
    return (
      <ParticipationRow>
        <Button
          asChild
          size="lg"
        >
          <Link
            to={ROUTES.login}
            search={{ from: signInFrom }}
          >
            {event.approvalMode === "approval" ? "Poslat žádost o účast" : "Přihlásit se na akci"}
          </Link>
        </Button>
        {/* Figma A-05d; sign-up keeps the way back too (B-012). One line: the button already
            says an account is needed, and the phone's bar took ~180 px with two (#469). With
            approval it is a request, as the home page's panel says (QA-A007) */}
        <ParticipationNote>
          {event.approvalMode === "approval"
            ? "Organizátor schvaluje účast. Po přihlášení tě vrátíme sem."
            : "Po přihlášení nebo registraci tě vrátíme sem."}
        </ParticipationNote>
      </ParticipationRow>
    )
  }
  // Figma A-05 · Stavy › Vlastní akce: the organizer's next step is the main action, joining
  // sits beside it (Q12: the organizer joins without approval); with no next step „Přijdu“ is it
  // an admin of the event's group manages it as the organizer does (#466), no request to
  // themselves (QA-A085)
  const isManager = isOrganizer || event.canManage
  const canJoinAtOnce = isManager || event.approvalMode === "open"
  // where the organizer finds the event again: not only in the toast after „Zveřejnit“, which
  // goes away (#281, review #278)
  const myEvents = isOrganizer ? <MyEventsNote /> : null
  if (manage && event.myParticipation === null && !event.isFull && canJoinAtOnce) {
    return (
      <ParticipationRow>
        <div className="flex gap-2">
          {manage}
          <JoinControl
            event={event}
            isManager={isManager}
            isPending={isPending}
            onJoin={onJoin}
            onLeave={onLeave}
            now={now}
            isSecondary
          />
        </div>
        {myEvents}
      </ParticipationRow>
    )
  }

  return (
    <ParticipationRow>
      {manage}
      <JoinControl
        // who manages the event raises the maximum instead of waiting (PO-08)
        waitlist={event.canManage ? undefined : waitlist}
        event={event}
        isManager={isManager}
        // „Přijdu“ beside „Nečekat na místo“ waits for it too: two answers at once would only
        // contradict each other (QA-A093)
        isPending={isPending || waitlist?.isPending === true}
        onJoin={onJoin}
        onLeave={onLeave}
        now={now}
      />
      {/* the place waited for is free (PO-08): „Přijdu“ takes it, or let go of the waiting */}
      {waitlist && event.isOnWaitlist && !event.isFull && event.myParticipation === null ? (
        <>
          {/* ties „Přijdu“ to the upozornění that brought them here (review #550) */}
          {/* with approval nobody gets it by being first: the organizer decides (#53) */}
          <ParticipationNote>
            {event.approvalMode === "approval"
              ? "Uvolnilo se místo. Pošli žádost, rozhodne organizátor."
              : "Uvolnilo se místo. Dostane ho, kdo se přihlásí první."}
          </ParticipationNote>
          <LeaveWaitlistButton
            isPending={isPending || waitlist.isPending}
            onLeave={waitlist.onLeave}
          />
        </>
      ) : null}
      {myEvents}
    </ParticipationRow>
  )
}
