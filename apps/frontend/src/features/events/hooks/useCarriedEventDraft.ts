import { useEffect, useRef, useState } from "react"

import type { EventFormValues } from "@/features/events/components/form/EventForm"
import {
  carryEventDraft,
  clearEventDraft,
  peekEventDraft,
  peekEventDraftCopyId,
  peekEventDraftNotifyPast,
  type DraftTarget,
} from "@/features/events/lib/eventDraftCarry"

/**
 * QA-11: the new-event form's side of „Pořádá“. `draftRef` goes to the EventForm, `carryTo` to
 * EventOrganizerChoice; `carried` is what the previous form held, read once when this one opens.
 * `copyId`: the event this form copies (`?z=`); it goes along with the draft, and so does the one
 * the carried draft was a copy of (`carriedCopyId`), so its photo can be uploaded on any form.
 * `carryTo`'s `shouldNotifyPast` is the copy's „Dát vědět lidem z minula“ (QA-A062): the next form
 * starts with it as it was left (`shouldNotifyPastCarried`).
 */
export function useCarriedEventDraft(target: DraftTarget, copyId?: string) {
  const draftRef = useRef<(() => EventFormValues) | null>(null)
  const [carried] = useState(() => peekEventDraft(target))
  const [carriedCopyId] = useState(() => peekEventDraftCopyId(target))
  const [shouldNotifyPastCarried] = useState(() => peekEventDraftNotifyPast(target))
  // read: it is this form's now, a later visit starts empty
  useEffect(() => clearEventDraft(), [])
  const carryTo = (next: DraftTarget, shouldNotifyPast?: boolean) => {
    const read = draftRef.current
    if (read) carryEventDraft(next, read(), copyId ?? carriedCopyId, shouldNotifyPast)
  }
  return { draftRef, carried, carriedCopyId, shouldNotifyPastCarried, carryTo }
}
