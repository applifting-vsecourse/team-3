import { useQuery } from "@tanstack/react-query"

import { eventParticipantsQueryOptions } from "@/features/events/api/eventsQueryOptions"

/** Who is in and who is waiting, for the organizer's management page (#43, #53). */
export function useEventParticipants(
  eventId: string,
  viewerId: string | null | undefined,
  isOrganizer: boolean,
  /** Over or cancelled: asked once, not every 10 s (QA-A089). */
  isFinal = false,
) {
  const query = useQuery(eventParticipantsQueryOptions(eventId, viewerId, isOrganizer, isFinal))
  return {
    participants: query.data?.participants,
    requests: query.data?.requests,
    isPending: query.isPending,
    error: query.error ?? undefined,
    retry: () => void query.refetch(),
  }
}
