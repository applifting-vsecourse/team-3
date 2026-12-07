import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { api } from "@/lib/api-client"

import { eventDetailSchema, type EventDetail } from "@/features/events/api/eventSchemas"
import { eventKeys } from "@/features/events/api/eventsQueryOptions"

/**
 * Saving an event for later and taking it back (PO-07, #546): PUT / DELETE
 * /api/events/:id/saved, both idempotent. The answer is the detail as the user
 * now sees it, so the button follows the server; Uložené in Moje refetches and the cards'
 * bookmark (#80) follows.
 * Nothing else moves: saving takes no place and changes no list's occupancy.
 */
export function useSaveEvent(eventId: string, viewerId: string) {
  const queryClient = useQueryClient()
  const detailKey = eventKeys.detail(eventId, viewerId)
  return useMutation({
    mutationFn: async (shouldSave: boolean): Promise<EventDetail> => {
      const path = `events/${encodeURIComponent(eventId)}/saved`
      return eventDetailSchema.parse(await (shouldSave ? api.put(path) : api.delete(path)).json())
    },
    onSuccess: async (event) => {
      // a waiting request refetches the detail every few seconds: an older answer mustn't win
      await queryClient.cancelQueries({ queryKey: detailKey })
      queryClient.setQueryData(detailKey, event)
      void queryClient.invalidateQueries({ queryKey: eventKeys.mine("saved", viewerId) })
      // an older answer on its way would light the bookmark back (review #710)
      await queryClient.cancelQueries({ queryKey: eventKeys.savedIds(viewerId) })
      queryClient.setQueryData(eventKeys.savedIds(viewerId), (ids: string[] | undefined) =>
        ids === undefined
          ? undefined
          : [...ids.filter((id) => id !== eventId), ...(event.saved ? [eventId] : [])],
      )
    },
    // e.g. cancelled meanwhile: the cached detail is out of date
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: detailKey })
    },
  })
}

/** What saving or taking it back says, the same on the detail and on a card (#546, #80). */
export function announceSaved(isSaved: boolean) {
  if (isSaved) {
    toast.success("Akce je uložená.", { description: "Najdeš ji v Moje › Akce › Uložené." })
  } else {
    toast.success("Akce už není mezi uloženými.")
  }
}
