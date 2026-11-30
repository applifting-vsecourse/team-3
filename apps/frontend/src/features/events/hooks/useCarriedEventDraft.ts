import { useEffect, useRef, useState } from "react"

import type { EventFormValues } from "@/features/events/components/EventForm"
import {
  carryEventDraft,
  clearEventDraft,
  peekEventDraft,
  type DraftTarget,
} from "@/features/events/lib/eventDraftCarry"

/**
 * QA-11: the new-event form's side of „Pořádá“. `draftRef` goes to the EventForm, `carryTo` to
 * EventOrganizerChoice; `carried` is what the previous form held, read once when this one opens.
 */
export function useCarriedEventDraft(target: DraftTarget) {
  const draftRef = useRef<(() => EventFormValues) | null>(null)
  const [carried] = useState(() => peekEventDraft(target))
  // read: it is this form's now, a later visit starts empty
  useEffect(() => clearEventDraft(), [])
  const carryTo = (next: DraftTarget) => {
    const read = draftRef.current
    if (read) carryEventDraft(next, read())
  }
  return { draftRef, carried, carryTo }
}
