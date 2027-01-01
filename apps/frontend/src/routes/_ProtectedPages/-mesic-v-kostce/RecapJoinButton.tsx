import { useMutationState, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Check, Clock, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { apiErrorCode } from "@/lib/api-client"

import { eventDetailQueryOptions, eventKeys } from "@/features/events/api/eventsQueryOptions"
import { useJoinEvent } from "@/features/events/hooks/useParticipation"
import type { RecapNext } from "@/features/recap/api/recapSchemas"

/**
 * „Jdu“ right on the card. The card goes away with every step and with a visit to the event, so
 * nothing about joining is kept in it: what I am in the event is the cached detail (joining and
 * leaving write it, here or on its page), and a request on its way or refused is the mutation's
 * own record. The recap itself is minutes old and knows neither.
 */
export function RecapJoinButton({ event, viewerId }: { event: RecapNext; viewerId: string }) {
  const queryClient = useQueryClient()
  // only read: the detail is there once I joined or opened it
  const detail = useQuery({ ...eventDetailQueryOptions(event.id, viewerId), enabled: false }).data
  const mutationKey = eventKeys.join(event.id, viewerId)
  const last = useMutationState({
    filters: { mutationKey, exact: true },
    select: ({ state }) => ({ status: state.status, error: state.error }),
  }).at(-1)
  const join = useJoinEvent(event.id, viewerId)
  const isSending = last?.status === "pending"
  const mine = detail?.myParticipation ?? null
  // Cancellation can leave the place on record. A full event, on the other hand, still has mine.
  const startsAt = detail?.startsAt ?? event.startsAt
  const isUpcoming = (detail?.status ?? "published") === "published" && startsAt > new Date()

  const send = () => {
    // asked of the cache, not of this render: two quick taps come before the next one
    if (queryClient.isMutating({ mutationKey, exact: true }) > 0) return
    // a promise, not `mutate`'s callbacks: those are dropped once one moves on to another card
    join.mutateAsync(null).catch((error: Error) => toast.error(error.message))
  }

  if (!isSending && isUpcoming && (mine === "approved" || mine === "pending")) {
    const Icon = mine === "approved" ? Check : Clock
    return (
      <p
        role="status"
        className="flex min-h-12 items-center gap-2 font-semibold"
      >
        <Icon
          aria-hidden
          className="size-5"
        />
        {mine === "approved" ? "Máš místo" : "Čeká na schválení"}
      </p>
    )
  }
  // the API said why not (full, cancelled, already decided): the same button would only say it again
  const isRefused = last?.status === "error" && apiErrorCode(last.error) !== undefined
  // with approval one may add a message to the organizer, which the detail asks for
  const shouldSeeDetail =
    !isUpcoming ||
    detail?.isFull === true ||
    (detail?.approvalMode ?? event.approvalMode) === "approval" ||
    mine !== null ||
    isRefused
  if (!isSending && shouldSeeDetail) {
    return (
      <Button
        asChild
        size="lg"
        className="h-12 text-base"
      >
        <Link
          to={ROUTES.eventDetail}
          params={{ eventId: event.id }}
          aria-label={`Podívat se na akci ${event.title}`}
        >
          Podívat se na akci
        </Link>
      </Button>
    )
  }
  return (
    <Button
      size="lg"
      aria-label={`Jdu na akci ${event.title}`}
      // not `disabled`: a second tap would fall through it and turn the card
      aria-disabled={isSending}
      className="h-12 px-8 text-base aria-disabled:opacity-50"
      onClick={send}
    >
      {isSending ? <Loader2 className="motion-safe:animate-spin" /> : null}
      Jdu
    </Button>
  )
}
