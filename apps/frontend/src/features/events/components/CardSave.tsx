import type { ReactNode } from "react"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import type { SaveEventToggleProps } from "@/features/events/components/SaveEventToggle"
import { useCardSave } from "@/features/events/hooks/useCardSave"

/**
 * The bookmark for one card of a list (#80): the lists where Figma has it wrap their card, the
 * card itself only draws what it gets – so a card in Moje's other tabs or on a rating page has
 * none, and a card rendered without the app's query client still works.
 */
export function CardSave({
  event,
  children,
}: {
  event: Pick<PublicEvent, "id" | "startsAt" | "endsAt"> & {
    status?: "published" | "cancelled" | "hidden"
  }
  children: (save: SaveEventToggleProps | null) => ReactNode
}) {
  return children(useCardSave(event))
}
