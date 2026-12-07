import { toast } from "sonner"

import { useViewerId } from "@/lib/useViewerId"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import type { SaveEventToggleProps } from "@/features/events/components/SaveEventToggle"
import { announceSaved } from "@/features/events/components/SaveEventToggle"
import { useSavedEventIds } from "@/features/events/hooks/useSavedEventIds"
import { useSaveEvent } from "@/features/events/hooks/useSaveEvent"
import { canSaveEvent } from "@/features/events/lib/savedEvents"

/**
 * The bookmark of a card (#80, Figma Karta akce/Záložka): for a signed-in viewer only, the same
 * rule as on the detail – a past or cancelled event can't be saved any more, a saved one can
 * always be taken back. Null: no bookmark (a visitor, the saved ones not known yet).
 */
export function useCardSave(
  event: Pick<PublicEvent, "id" | "startsAt" | "endsAt"> & {
    status?: "published" | "cancelled" | "hidden"
  },
): SaveEventToggleProps | null {
  const viewerId = useViewerId()
  const savedIds = useSavedEventIds(viewerId).data
  const save = useSaveEvent(event.id, viewerId ?? "")
  if (!viewerId || !savedIds) return null
  const isSaved = savedIds.has(event.id)
  const isOffered = canSaveEvent(
    { ...event, status: event.status ?? "published", saved: isSaved },
    // a list shows only what the viewer may open, members-only events included
    { isSignedIn: true, isOutsideGroup: false },
  )
  if (!isOffered) return null
  return {
    isSaved,
    isPending: save.isPending,
    onSavedChange: (shouldSave) =>
      save.mutate(shouldSave, {
        onSuccess: (updated) => announceSaved(updated.saved),
        // the API's 409 says why, in Czech (e.g. „Zrušenou akci uložit nejde.“)
        onError: (saveError) => toast.error(saveError.message),
      }),
  }
}
