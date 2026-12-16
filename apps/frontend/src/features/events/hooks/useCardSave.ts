import { useState } from "react"
import { toast } from "sonner"

import { useViewerId } from "@/lib/useViewerId"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import type { SaveEventToggleProps } from "@/features/events/components/card/SaveEventToggle"
import { useSavedEventIds } from "@/features/events/hooks/useSavedEventIds"
import { announceSaved, useSaveEvent } from "@/features/events/hooks/useSaveEvent"
import { canSaveEvent } from "@/features/events/lib/savedEvents"

// disabled while the saved ones load: nothing to do
const ignoreWhileLoading = () => undefined

/**
 * The bookmark of a card (#80, Figma Karta akce/Záložka): for a signed-in viewer only, the same
 * rule as on the detail – a past or cancelled event can't be saved any more, a saved one can
 * always be taken back. Null: no bookmark (a visitor, or a past event not saved).
 *
 * While the saved ones load, a disabled bookmark keeps its place, so the titles don't reflow
 * when it comes. Once offered it stays: taking back a past one leaves it, unpressed, where the
 * keyboard's focus is – saving it again the API refuses with its reason (review #710).
 */
export function useCardSave(
  event: Pick<PublicEvent, "id" | "startsAt" | "endsAt"> & {
    status?: "published" | "cancelled" | "hidden"
  },
): SaveEventToggleProps | null {
  const viewerId = useViewerId()
  const savedIds = useSavedEventIds(viewerId).data
  const save = useSaveEvent(event.id, viewerId ?? "")
  // taken back here: a past one stays offered until the list is left
  const [isTakenBack, setTakenBack] = useState(false)
  if (!viewerId) return null
  if (!savedIds) return { isSaved: false, isPending: true, onSavedChange: ignoreWhileLoading }
  const isSaved = savedIds.has(event.id)
  const isOffered = canSaveEvent(
    { ...event, status: event.status ?? "published", saved: isSaved },
    // a list shows only what the viewer may open, members-only events included
    { isSignedIn: true, isOutsideGroup: false },
  )
  if (!isOffered && !isTakenBack) return null
  return {
    isSaved,
    isPending: save.isPending,
    onSavedChange: (shouldSave) =>
      save.mutate(shouldSave, {
        onSuccess: (updated) => {
          if (!updated.saved) setTakenBack(true)
          announceSaved(updated.saved)
        },
        // the API's 409 says why, in Czech (e.g. „Zrušenou akci uložit nejde.“)
        onError: (saveError) => toast.error(saveError.message),
      }),
  }
}
