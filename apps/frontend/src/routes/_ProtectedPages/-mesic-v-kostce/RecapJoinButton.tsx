import { Link } from "@tanstack/react-router"
import { Check, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import { useJoinEvent } from "@/features/events/hooks/useParticipation"
import type { RecapNext } from "@/features/recap/api/recapSchemas"

/**
 * „Jdu“ right on the card. An event with approval may ask for a message to the organizer, so it
 * leads to its detail instead.
 */
export function RecapJoinButton({ event, viewerId }: { event: RecapNext; viewerId: string }) {
  const join = useJoinEvent(event.id, viewerId)
  if (event.approvalMode === "approval") {
    return (
      <Button
        asChild
        size="lg"
        variant="outline"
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
  if (join.isSuccess) {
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
      disabled={join.isPending}
      onClick={() => join.mutate(null, { onError: (error) => toast.error(error.message) })}
    >
      {join.isPending ? <Loader2 className="animate-spin" /> : null}
      Jdu
    </Button>
  )
}
