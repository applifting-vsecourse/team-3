import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { Check, ChevronDown, Info, Loader2, LogOut, Plus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { RequestDialog } from "@/components/RequestDialog/RequestDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { goingLabel, happeningThanks, isMinimumReachedByLast } from "@/lib/occupancy"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { HasPlace } from "@/features/events/components/HasPlace"
import { NextEventLine } from "@/features/events/components/NextEventLine"
import {
  LeaveWaitlistButton,
  WaitlistControl,
  type WaitlistActions,
} from "@/features/events/components/WaitlistControl"
import {
  formatOnEventDay,
  formatRequestEventStart,
  isEventOver,
} from "@/features/events/lib/formatEvent"
import { canRateEvent, canRateParticipants, ratingOpensPhrase } from "@/features/events/lib/rating"
import { shareNudge } from "@/features/events/lib/shareNudge"

// Signed in means verified (#236): an unverified e-mail can't sign in, and an
// old session gets the API's 403 EMAIL_NOT_VERIFIED as the error message.
export type Viewer = { id: string }

/** Where a joined user sees what the organizer changes. */
const changesLine = "Změny akce uvidíš tady a v Mých akcích."

/** The way back from signing in that puts the visitor on the waitlist (QA-A008). */
export const withWaitIntent = (from: string): string =>
  `${from}${from.includes("?") ? "&" : "?"}cekat=1`

type ParticipationActionProps = {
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

  if (event.status === "cancelled") return manage ? <Row>{manage}</Row> : null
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
      <Row>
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
      </Row>
    )
  }
  if (event.startsAt <= now) {
    // PO 26. 11.: while it is on, say when and how the rating comes — for who will rate
    const willBeRated = event.missingToMin === 0
    const opens = ratingOpensPhrase(event)
    return (
      <Row>
        {manage}
        <Note>
          {isOrganizer && willBeRated
            ? `Akce právě probíhá. Účastníky ohodnotíš tady na detailu ${opens}.`
            : event.myParticipation === "approved"
              ? willBeRated
                ? `Akce právě probíhá a máš na ní místo. Ohodnotit ji půjde tady na detailu ${opens}.`
                : "Akce už začala. Máš na ní místo."
              : "Akce už začala."}
        </Note>
      </Row>
    )
  }

  if (outsideGroup !== undefined) return outsideGroup === null ? null : <Row>{outsideGroup}</Row>

  // A full event offers a visitor no place, only waiting for one, through signing in (QA-A008,
  // past PO-08's „Plno“ for a visitor); someone signed out who has a place or a request still
  // gets back to it.
  if (!viewer && event.isFull) {
    return (
      <Row>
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
            <Note>Akce je plná. Až se místo uvolní, dáme ti vědět.</Note>
          </>
        ) : (
          <FullButton />
        )}
        <SimilarEvents event={event} />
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
      </Row>
    )
  }
  if (!viewer) {
    return (
      <Row>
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
        <Note>
          {event.approvalMode === "approval"
            ? "Organizátor schvaluje účast. Po přihlášení tě vrátíme sem."
            : "Po přihlášení nebo registraci tě vrátíme sem."}
        </Note>
      </Row>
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
      <Row>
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
      </Row>
    )
  }

  return (
    <Row>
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
          <Note>
            {event.approvalMode === "approval"
              ? "Uvolnilo se místo. Pošli žádost, rozhodne organizátor."
              : "Uvolnilo se místo. Dostane ho, kdo se přihlásí první."}
          </Note>
          <LeaveWaitlistButton
            isPending={isPending || waitlist.isPending}
            onLeave={waitlist.onLeave}
          />
        </>
      ) : null}
      {myEvents}
    </Row>
  )
}

/**
 * „Najdeš ji v Moje akce › Pořádám“ on the organizer's own upcoming event (#281), in the
 * desktop panel; a phone's action bar stays two buttons, Moje is one tap away in the bottom nav.
 */
function MyEventsNote() {
  return (
    <p
      data-slot="participation-note"
      className="text-sm text-muted-foreground max-md:hidden"
    >
      Najdeš ji v{" "}
      <Link
        to={ROUTES.myEvents}
        search={{ tab: "poradam" }}
        className="font-medium text-foreground underline underline-offset-4"
      >
        Moje akce › Pořádám
      </Link>
      .
    </p>
  )
}

type JoinControlProps = Pick<
  ParticipationActionProps,
  "event" | "isPending" | "onJoin" | "onLeave" | "waitlist"
> & {
  now: Date
  /**
   * The organizer, or an admin of the event's group (#466): joins without a request (Q12,
   * QA-A085) and makes the changes themselves.
   */
  isManager: boolean
  /** „Přijdu“ beside the organizer's next step (#557): outline, the primary button stays one (Figma A-05 · Stavy). */
  isSecondary?: boolean
}

function JoinControl({
  event,
  isManager,
  waitlist,
  isPending,
  onJoin,
  onLeave,
  now,
  isSecondary = false,
}: JoinControlProps) {
  // The control just used goes away with the change („Poslat žádost“ →
  // „Čeká na schválení“), so focus moves to what replaced it instead of
  // falling to <body>: the new state, or the button to come back.
  const shouldFocusNewState = useRef(false)
  const newState = useRef<HTMLElement | null>(null)
  const focusTarget = useCallback((node: HTMLElement | null) => {
    newState.current = node
  }, [])
  useEffect(() => {
    if (!shouldFocusNewState.current) return
    shouldFocusNewState.current = false
    newState.current?.focus()
  }, [event.myParticipation])
  // „Máš místo“ (and „Díky tobě se akce koná…“ when this sign-up reached the minimum,
  // DESIGN.md › Máš místo) only at the moment of joining, known only here — a reload or a
  // later visit says „Jdu“ (PO 26. 11., #422)
  const [hasJustJoined, setHasJustJoined] = useState(false)
  const [hasReachedMinimum, setHasReachedMinimum] = useState(false)
  // The page's cache shows the place before `onJoin` resolves (React Query's onSuccess), so
  // the thanks and the dot are worked out in the render that first shows it — not one render
  // later, after a screen reader has read the other line (review #259). The detail then is
  // the API's answer, so its numbers decide, not the ones from before the click.
  const [isJoining, setIsJoining] = useState(false)
  if (isJoining && event.myParticipation !== null) {
    setIsJoining(false)
    // answered without a place (a request): nothing to thank for
    if (event.myParticipation === "approved") {
      setHasJustJoined(true)
      setHasReachedMinimum(isMinimumReachedByLast(event))
    }
  }
  const change = (action: () => Promise<unknown>) => async () => {
    shouldFocusNewState.current = true
    try {
      await action()
    } catch (error) {
      shouldFocusNewState.current = false
      throw error
    }
  }

  switch (event.myParticipation) {
    case "approved": {
      // gone again once someone leaves and the minimum is missed
      const isThanks = hasReachedMinimum && event.missingToMin === 0
      // below the minimum the next step is filling it (PO-06, #533): the page makes its share
      // button the main one, this says why
      const nudge = shareNudge(event, now)
      return (
        <>
          {/* focused from code only (after a change), as Status */}
          <div
            ref={focusTarget}
            tabIndex={-1}
            // the page's bar lays the state on a line of its own, the buttons under it (#538)
            data-participation="state"
            className="rounded-lg outline-offset-4"
          >
            {/* PO 26. 11.: „Máš místo“ is the moment of joining, a flash — coming back to the
                event later shows the plain state, „Jdu“, not the block again */}
            {hasJustJoined ? (
              <HasPlace
                line={
                  isThanks
                    ? happeningThanks(event)
                    : (nudge ??
                      // the organizer makes the changes, nobody needs to tell them
                      (isManager ? undefined : changesLine))
                }
                isFillAnimated
              />
            ) : nudge ? (
              // below the minimum, why the page's „Sdílet odkaz“ is the main button (#533)
              <p className="text-sm font-medium">{nudge}</p>
            ) : null}
          </div>
          <GoingMenu
            label={goingLabel(event.missingToMin)}
            isPending={isPending}
            onLeave={change(onLeave)}
          />
        </>
      )
    }
    case "pending":
      return (
        <>
          {/* Figma's „Až ji organizátor schválí, přijde ti e-mail.“ comes with the e-mails
              (#177); until then say where the decision shows */}
          <div
            ref={focusTarget}
            tabIndex={-1}
            className="rounded-lg outline-offset-4"
          >
            <Alert variant="info">
              <Info />
              <AlertTitle>Žádost čeká na schválení</AlertTitle>
              <AlertDescription>Rozhodnutí uvidíš tady a v Mých akcích.</AlertDescription>
            </Alert>
          </div>
          <ConfirmButton
            variant="outline"
            label="Stáhnout žádost"
            title="Stáhnout žádost o účast?"
            description="Organizátor ji pak už nebude moct schválit."
            isPending={isPending}
            onConfirm={change(onLeave)}
          />
        </>
      )
    case "rejected":
      // Figma A-05 · Stavy › Žádost zamítnutá; a new request isn't possible (team, 4. 11.).
      // Hlas aplikace's wording: passive, so the organizer gets no gendered verb (DESIGN.md › Copy).
      return (
        <>
          <Alert variant="neutral">
            <Info />
            <AlertTitle>Tentokrát to nevyšlo</AlertTitle>
            <AlertDescription>
              Tvoje žádost o účast nebyla přijata. Mrkni na podobné akce v okolí.
            </AlertDescription>
          </Alert>
          <SimilarEvents
            event={event}
            variant="outline"
          />
        </>
      )
    case "removed":
      return <Note>Na akci už nemáš místo.</Note>
    case null:
      break
  }

  if (event.isFull) {
    return (
      <>
        {waitlist ? (
          <WaitlistControl
            event={event}
            {...waitlist}
            isPending={isPending || waitlist.isPending}
          />
        ) : (
          <FullButton />
        )}
        <SimilarEvents event={event} />
      </>
    )
  }
  // the organizer joins at once even with approval (Q12); anyone else asks
  if (event.approvalMode === "approval" && !isManager) {
    return (
      <>
        <RequestDialog
          title="Poslat žádost o účast?"
          description={`${event.title}, ${formatRequestEventStart(event.startsAt)}. Organizátor žádost schválí nebo zamítne; do začátku akce ji můžeš stáhnout.`}
          label="Zpráva pro organizátora (nepovinné)"
          isPending={isPending}
          onSend={(message) => change(() => onJoin(message))()}
        >
          <Button
            ref={focusTarget}
            size="lg"
            // a second request while the first is on its way would only fail
            disabled={isPending}
          >
            Poslat žádost
          </Button>
        </RequestDialog>
        {/* Figma A-05, under the button in the bar */}
        <Note>Organizátor žádost schválí, nebo zamítne. Do začátku akce ji můžeš stáhnout.</Note>
      </>
    )
  }
  // the API's answer tells whether this place reached the minimum; the cached numbers from
  // before the click may be stale (someone else may have joined meanwhile)
  const join = change(async () => {
    setIsJoining(true)
    try {
      await onJoin()
    } catch (error) {
      // refused: the button stays, nothing to thank for
      setIsJoining(false)
      throw error
    }
  })
  return (
    <Button
      ref={focusTarget}
      variant={isSecondary ? "outline" : "default"}
      size="lg"
      disabled={isPending}
      // a refusal is the page's toast; the button stays to try again
      onClick={() => join().catch(() => undefined)}
    >
      {isPending ? <Loader2 className="size-4 animate-spin" /> : isSecondary ? <Plus /> : null}
      {/* beside the organizer's „Vyřídit žádosti“ it is clearly their own place (N39) */}
      {isSecondary ? "Jdu taky" : "Přijdu"}
    </Button>
  )
}

// Muted, not lime: lime is for what you can do (DESIGN.md, „Plno“ is muted);
// a disabled lime button reads as broken.
function FullButton() {
  return (
    <Button
      variant="outline"
      size="lg"
      disabled
    >
      Plno
    </Button>
  )
}

type ConfirmButtonProps = {
  /** Figma A-05 · Stavy: „Odhlásit se“ ghost under „Máš místo“ / „Jdu“, „Stáhnout žádost“ outline. */
  variant?: "ghost" | "outline"
  label: string
  title: string
  description: string
  isPending: boolean
  /** Resolves once done, and the dialog closes; rejects, and it stays open to try again. */
  onConfirm: () => Promise<unknown>
  /** A hook for the page's layout (the phone's bar, the desktop panel). */
  "data-participation"?: string
}

/**
 * Figma A-05b: leaving and withdrawing are confirmed, so a stray tap doesn't
 * give the place away (a request has its own dialog with a message, #175).
 * Like „Zrušit akci?“, the dialog waits for the answer: it doesn't close on a
 * request that may still fail. The button is `ghost`: once in, „Jdu“ / „Čeká
 * na schválení“ is what the bar says. Withdrawing a request is `outline`, as in
 * Figma A-05 · Stavy.
 */
function ConfirmButton({
  variant = "ghost",
  label,
  title,
  description,
  isPending,
  onConfirm,
  "data-participation": participationSlot,
}: ConfirmButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <DialogTrigger asChild>
        <Button
          variant={variant}
          size="lg"
          data-participation={participationSlot}
          // a second confirmation while the first is on its way would only fail
          disabled={isPending}
        >
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            disabled={isPending}
            onClick={async () => {
              try {
                await onConfirm()
                setIsOpen(false)
              } catch {
                // the page's toast says why; the dialog stays to try again
              }
            }}
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * „Jdu · koná se ▾“ (N40, N39, Figma A-05g · Lišta s akcí): my place and whether the event
 * happens (PO-06, #533) as one outline button; its menu says „Jdeš na akci“ and holds „Odhlásit
 * se z akce“ — a quiet item, never a second button beside the state — confirmed in a dialog, so
 * a stray tap doesn't give the place away (A-05b). The page puts it after its main „Sdílet
 * odkaz“ while that is the next step (#538).
 */
function GoingMenu({
  label,
  isPending,
  onLeave,
}: {
  label: string
  isPending: boolean
  /** Resolves once done, and the dialog closes; rejects, and it stays open to try again. */
  onLeave: () => Promise<unknown>
}) {
  const [isConfirming, setIsConfirming] = useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="lg"
            data-participation="leave"
            disabled={isPending}
          >
            <Check
              aria-hidden
              className="size-4"
            />
            {label}
            <ChevronDown
              aria-hidden
              className="size-4"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="min-w-(--radix-dropdown-menu-trigger-width)"
        >
          <DropdownMenuLabel className="text-muted-foreground">Jdeš na akci</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => setIsConfirming(true)}>
            <LogOut aria-hidden />
            Odhlásit se z akce
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={isConfirming}
        onOpenChange={setIsConfirming}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Odhlásit se z akce?</DialogTitle>
            <DialogDescription>Místo se uvolní pro další zájemce.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zpět</Button>
            </DialogClose>
            <Button
              disabled={isPending}
              onClick={async () => {
                try {
                  await onLeave()
                  setIsConfirming(false)
                } catch {
                  // the page's toast says why; the dialog stays to try again
                }
              }}
            >
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              Odhlásit se
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/**
 * The past event's one primary action for who was there: the rating page (C-03, #66). Once
 * rated, the same page to change it, as a secondary button that says the stars given — the
 * primary „Ohodnotit akci“ read as if the rating hadn't been saved (#528).
 */
function RateLink({ eventId, stars }: { eventId: string; stars: number | null }) {
  return (
    <Button
      asChild
      variant={stars === null ? "default" : "outline"}
      size="lg"
    >
      <Link
        to={ROUTES.rateEvent}
        params={{ eventId }}
      >
        {stars === null ? (
          "Ohodnotit akci"
        ) : (
          // the star is read „4 z 5 hvězd“, not „černá hvězda 4“ (QA-A142, as StarsShown)
          <>
            Tvoje hodnocení <span aria-hidden>★ {stars}</span>
            <span className="sr-only">{stars} z 5 hvězd</span> · Upravit
          </>
        )}
      </Link>
    </Button>
  )
}

/** The organizer's way to rate the participants, from the detail (D-05, PO 26. 11.). */
function RateParticipantsLink({ eventId }: { eventId: string }) {
  return (
    <Button
      asChild
      size="lg"
    >
      <Link
        to={ROUTES.rateParticipants}
        params={{ eventId }}
      >
        Ohodnotit účastníky
      </Link>
    </Button>
  )
}

// Stacked, the buttons take the width of the bar or the panel (Figma A-05, A-05d).
// The desktop panel lays the column into its own and puts the notes after „Sdílet odkaz“.
function Row({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="participation"
      className="flex flex-col gap-3"
    >
      {children}
    </div>
  )
}

function Note({ children }: { children: string }) {
  return (
    <p
      data-slot="participation-note"
      className="text-sm text-muted-foreground"
    >
      {children}
    </p>
  )
}

/** /akce with the same activity in the same locality (UX audit U2). */
const similarEventsSearch = (event: EventDetail) => ({
  lokalita: event.locality.slug,
  aktivita: event.activity.slug,
})

/**
 * „Podobné akce v okolí“ (Figma A-05 · Stavy, UX audit U2): /akce with the same activity in
 * the same locality, so a full event or a rejected request isn't a dead end.
 */
function SimilarEvents({
  event,
  variant = "ghost",
}: {
  event: EventDetail
  variant?: "ghost" | "outline"
}) {
  return (
    <Button
      asChild
      variant={variant}
      size="lg"
      className={variant === "ghost" ? "self-start" : undefined}
    >
      <Link
        to={ROUTES.events}
        search={similarEventsSearch(event)}
      >
        Podobné akce v okolí
      </Link>
    </Button>
  )
}
