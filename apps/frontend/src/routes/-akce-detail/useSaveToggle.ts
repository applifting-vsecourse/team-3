import { toast } from "sonner"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import type { SaveEventToggleProps } from "@/features/events/components/card/SaveEventToggle"
import { announceSaved, useSaveEvent } from "@/features/events/hooks/useSaveEvent"
import { canSaveEvent } from "@/features/events/lib/savedEvents"

type Viewer = { viewerId: string | null; isOutsideGroup: boolean }

/** „Uložit akci“, a bookmark that takes no place; undefined where the viewer can't save it. */
export function useSaveToggle(
  eventId: string,
  event: EventDetail | undefined,
  { viewerId, isOutsideGroup }: Viewer,
): Omit<SaveEventToggleProps, "placement"> | undefined {
  const saveEvent = useSaveEvent(eventId, viewerId ?? "")
  if (!event || !canSaveEvent(event, { isSignedIn: viewerId !== null, isOutsideGroup })) {
    return undefined
  }
  return {
    isSaved: event.saved,
    isPending: saveEvent.isPending,
    onSavedChange: (shouldSave) =>
      saveEvent.mutate(shouldSave, {
        onSuccess: (updated) => announceSaved(updated.saved),
        // the API's 409 says why, in Czech (e.g. „Zrušenou akci uložit nejde.“)
        onError: (saveError) => toast.error(saveError.message),
      }),
  }
}
