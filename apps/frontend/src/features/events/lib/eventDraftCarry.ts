import type { EventFormValues } from "@/features/events/components/form/EventForm"

/**
 * QA-11: „Pořádá: Já / skupina“ opens another form; what was typed comes along. Kept in memory
 * only, for the one switch: never in the URL or the storage — a picked photo is a File, and a
 * draft is nobody else's business. Gone on a reload, as any unsent form.
 */

/** The form a switch leads to: a group's id, or null for one's own event. */
export type DraftTarget = string | null

let carried: {
  target: DraftTarget
  values: EventFormValues
  copyId?: string
  shouldNotifyPast?: boolean
} | null = null

/**
 * `copyId`: the event the draft is a copy of (PO-11, #534) — its photo is in the draft only as a
 * preview, the next form downloads it again to upload it with the new event. `shouldNotifyPast`:
 * the copy's „Dát vědět lidem z minula“ (QA-A062), as it was left.
 */
export function carryEventDraft(
  target: DraftTarget,
  values: EventFormValues,
  copyId?: string,
  shouldNotifyPast?: boolean,
): void {
  carried = { target, values, copyId, shouldNotifyPast }
}

/** The draft carried to this form, if any; it stays until `clearEventDraft` (StrictMode reads twice). */
export function peekEventDraft(target: DraftTarget): EventFormValues | undefined {
  return carried?.target === target ? carried.values : undefined
}

/** The event the draft carried to this form is a copy of, if any. */
export function peekEventDraftCopyId(target: DraftTarget): string | undefined {
  return carried?.target === target ? carried.copyId : undefined
}

/** The carried copy's „Dát vědět lidem z minula“, if the previous form had it (QA-A062). */
export function peekEventDraftNotifyPast(target: DraftTarget): boolean | undefined {
  return carried?.target === target ? carried.shouldNotifyPast : undefined
}

export function clearEventDraft(): void {
  carried = null
}

/** Nothing typed yet: the starting activity, locality and way of joining don't count. */
export function isDraftEmpty(values: EventFormValues): boolean {
  const typed = [
    values.title,
    values.description,
    values.address,
    values.day,
    values.start,
    values.end,
    values.minParticipants,
    values.maxParticipants,
    // the practical details (#543)
    values.price,
    values.whatToBring,
  ]
  return (
    typed.every((value) => !value?.trim()) && values.place === null && values.image.kind !== "file"
  )
}

/** The group the draft goes to: its activity is the event's, its locality the start. */
export type DraftGroup = { activityId: string; localityId: string }

/**
 * The draft fitted to the other organizer: everything stays but what belongs to a group — a
 * group's event has the group's activity, and who sees it is picked anew for each group. The
 * note says what stayed (if anything was typed) and what changed, in one line; null when neither.
 */
export function fitCarriedDraft(
  values: EventFormValues,
  group: DraftGroup | null,
): { draft: Partial<EventFormValues>; note: string | null } {
  const { activityId, localityId, visibility, ...rest } = values
  const draft: Partial<EventFormValues> = { ...rest }
  const changed: string[] = []
  if (group) {
    if (activityId && activityId !== group.activityId) {
      changed.push("Aktivita je teď podle skupiny.")
    }
    // the locality follows a place already set (#417); without one the group's (review #521:
    // the previous form always had a locality – its own group's – so it never gave way)
    draft.localityId = values.address?.trim() && localityId ? localityId : group.localityId
  } else {
    // one's own event keeps the group's activity: it can be changed here
    if (activityId) draft.activityId = activityId
    if (localityId) draft.localityId = localityId
  }
  if (visibility === "members") {
    changed.push(group ? "Kdo akci uvidí, vyber znovu." : "Akce bez skupiny je veřejná.")
  }
  // „zůstaly“ only when something was typed (review #521); otherwise just what changed
  const said = isDraftEmpty(values) ? changed : ["Vyplněné údaje zůstaly.", ...changed]
  return { draft, note: said.length > 0 ? said.join(" ") : null }
}
