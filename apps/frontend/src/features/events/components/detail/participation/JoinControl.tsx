import { useCallback, useEffect, useRef, useState } from "react"
import { Info, Loader2, Plus } from "lucide-react"

import { RequestDialog } from "@/components/RequestDialog/RequestDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { goingLabel, happeningThanks, isMinimumReachedByLast } from "@/lib/occupancy"

import { HasPlace } from "@/features/events/components/detail/HasPlace"
import { formatRequestEventStart } from "@/features/events/lib/formatEvent"
import { shareNudge } from "@/features/events/lib/shareNudge"

import { FullEventButton } from "./FullEventButton"
import { GoingMenu } from "./GoingMenu"
import { JoinConfirmButton } from "./JoinConfirmButton"
import type { ParticipationActionProps } from "./ParticipationAction"
import { ParticipationNote } from "./ParticipationNote"
import { SimilarEventsLink } from "./SimilarEventsLink"
import { WaitlistControl } from "./WaitlistControl"

/** Where a joined user sees what the organizer changes. */
const changesLine = "Změny akce uvidíš tady a v Mých akcích."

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

export function JoinControl({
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
          <JoinConfirmButton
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
          <SimilarEventsLink
            event={event}
            variant="outline"
          />
        </>
      )
    case "removed":
      return <ParticipationNote>Na akci už nemáš místo.</ParticipationNote>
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
          <FullEventButton />
        )}
        <SimilarEventsLink event={event} />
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
        <ParticipationNote>
          Organizátor žádost schválí, nebo zamítne. Do začátku akce ji můžeš stáhnout.
        </ParticipationNote>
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
