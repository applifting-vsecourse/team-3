import { useEffect, useRef } from "react"
import { Loader2 } from "lucide-react"

import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { Button } from "@/components/ui/button"

import type { EventDetail } from "@/features/events/api/eventSchemas"

export type WaitlistActions = {
  /** Either change is on its way. */
  isPending: boolean
  /** Resolve once the user waits; reject when refused – the page's toast says why. */
  onJoin: () => Promise<unknown>
  /** Resolve once the user no longer waits. */
  onLeave: () => Promise<unknown>
}

type WaitlistControlProps = WaitlistActions & {
  event: Pick<EventDetail, "isOnWaitlist" | "approvalMode">
}

/**
 * A full event isn't a dead end (PO-08, #547): „Čekat na místo“ instead of a disabled „Plno“,
 * then „Čekám na místo“ with the way out. Waiting is no place and no request: when one frees
 * up, everyone waiting hears of it and whoever joins first has it — nothing is held for anyone,
 * so the line says so.
 */
export function WaitlistControl({ event, isPending, onJoin, onLeave }: WaitlistControlProps) {
  // the button just used goes away with the change, so focus moves to what replaced it
  // instead of falling to <body> (as „Přijdu“ → „Jdu“)
  const shouldFocusNewState = useRef(false)
  const newState = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!shouldFocusNewState.current) return
    shouldFocusNewState.current = false
    newState.current?.focus()
  }, [event.isOnWaitlist])
  const change = (action: () => Promise<unknown>) => () => {
    shouldFocusNewState.current = true
    action().catch(() => {
      // refused: the page's toast says why, the button stays to try again
      shouldFocusNewState.current = false
    })
  }

  if (event.isOnWaitlist) {
    return (
      <>
        {/* focused from code only (after a change) */}
        <p
          ref={(node) => {
            newState.current = node
          }}
          tabIndex={-1}
          className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg text-sm outline-offset-4"
        >
          <StatusBadge status={{ kind: "waitlisted" }} />
          <span className="text-muted-foreground">
            Až se místo uvolní, dáme ti vědět.{" "}
            {event.approvalMode === "approval"
              ? "Pak pošleš žádost a rozhodne organizátor."
              : "Dostane ho, kdo se přihlásí první."}
          </span>
        </p>
        <Button
          variant="ghost"
          size="lg"
          disabled={isPending}
          onClick={change(onLeave)}
        >
          {isPending ? <Loader2 className="animate-spin" /> : null}
          Nečekat na místo
        </Button>
      </>
    )
  }
  return (
    <>
      <Button
        ref={(node) => {
          newState.current = node
        }}
        size="lg"
        disabled={isPending}
        onClick={change(onJoin)}
      >
        {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
        Čekat na místo
      </Button>
      <p
        data-slot="participation-note"
        className="text-sm text-muted-foreground"
      >
        Akce je plná. Až se místo uvolní, dáme ti vědět.
      </p>
    </>
  )
}

/**
 * The place this user waited for is free (PO-08): „Přijdu“ takes it, this lets go of the
 * waiting without joining — otherwise the next freed place would be news again.
 */
export function LeaveWaitlistButton({
  isPending,
  onLeave,
}: {
  isPending: boolean
  onLeave: () => Promise<unknown>
}) {
  return (
    <Button
      variant="ghost"
      size="lg"
      className="self-start"
      disabled={isPending}
      onClick={() => onLeave().catch(() => undefined)}
    >
      {isPending ? <Loader2 className="animate-spin" /> : null}
      Nečekat na místo
    </Button>
  )
}
