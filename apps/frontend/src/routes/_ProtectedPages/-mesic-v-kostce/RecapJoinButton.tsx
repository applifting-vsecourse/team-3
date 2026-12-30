import { Link } from "@tanstack/react-router"
import { Check, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import { useJoinEvent } from "@/features/events/hooks/useParticipation"
import type { RecapNext } from "@/features/recap/api/recapSchemas"

type RecapJoinButtonProps = {
  event: RecapNext
  viewerId: string
  /** Kept outside: the card goes away with every step and would offer „Jdu“ again. */
  isJoined: boolean
  onJoined: () => void
}

/**
 * „Jdu“ right on the card. An event with approval may ask for a message to the organizer, so it
 * leads to its detail instead.
 */
export function RecapJoinButton({ event, viewerId, isJoined, onJoined }: RecapJoinButtonProps) {
  const join = useJoinEvent(event.id, viewerId)
  const send = () => {
    if (join.isPending) return
    // a promise, not `mutate`'s callbacks: those are dropped once one moves on to another card
    void join.mutateAsync(null).then(onJoined, (error: Error) => toast.error(error.message))
  }
  if (event.approvalMode === "approval") {
    return (
      <Button
        asChild
        size="lg"
        variant="outline"
        // the grey edge is only 2.4:1 on the row
        className="border-on-hero"
      >
        <Link
          to={ROUTES.eventDetail}
          params={{ eventId: event.id }}
          aria-label={`Podívat se na akci ${event.title}`}
        >
          Detail
        </Link>
      </Button>
    )
  }
  if (isJoined) {
    return (
      <p
        role="status"
        className="flex items-center gap-1 text-sm font-semibold"
      >
        <Check
          aria-hidden
          className="size-4"
        />
        Máš místo
      </p>
    )
  }
  return (
    <Button
      size="lg"
      aria-label={`Jdu na akci ${event.title}`}
      // not `disabled`: a second tap would fall through it and turn the card
      aria-disabled={join.isPending}
      className="aria-disabled:opacity-50"
      onClick={send}
    >
      {join.isPending ? <Loader2 className="animate-spin" /> : null}
      Jdu
    </Button>
  )
}
