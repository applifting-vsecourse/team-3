import { useEffect, useMemo, type RefObject } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { initialImageValue } from "@/components/ImageField/ImageField"
import { useRevealFormErrors } from "@/components/ui/form"

import type { EventInput } from "@/features/events/api/eventSchemas"
import { buildEventFormSchema, type EventFormValues } from "@/features/events/lib/eventFormSchema"
import { eventFormDefaults } from "@/features/events/lib/eventFormValues"

type Options = {
  approvedCount: number
  initialValues?: Partial<EventInput>
  draft?: Partial<EventFormValues>
  draftRef?: RefObject<(() => EventFormValues) | null>
  initialImageSrc?: string | null
  /** A new group event whose members-only option needs Plus. */
  isMembersOnlyLocked: boolean
  /** A group that paused recruiting starts its event members-only, unless that needs Plus. */
  isMembersOnlyAtStart: boolean
  errorMessage?: string | null
  imageRefusal?: { imageError: string } | null
  onDirtyChange?: (isDirty: boolean) => void
}

/** The event form's state, and what it tells the page: the typed draft and unsaved changes. */
export function useEventForm(options: Options) {
  const { approvedCount, initialValues, draftRef, imageRefusal, onDirtyChange } = options
  const initialOffAppCount = initialValues?.offAppCount ?? 0
  const { isMembersOnlyLocked } = options
  const schema = useMemo(
    () => buildEventFormSchema(approvedCount, initialOffAppCount, isMembersOnlyLocked),
    [approvedCount, initialOffAppCount, isMembersOnlyLocked],
  )
  const form = useForm<EventFormValues>({
    resolver: zodResolver(schema),
    // useRevealFormErrors focuses instead, after scrolling its own way
    shouldFocusError: false,
    defaultValues: eventFormDefaults({
      initialValues,
      draft: options.draft,
      image: initialImageValue(options.initialImageSrc),
      isMembersOnlyAtStart: options.isMembersOnlyAtStart,
    }),
  })

  useEffect(() => {
    if (!draftRef) return
    draftRef.current = () => form.getValues()
    return () => {
      draftRef.current = null
    }
  }, [draftRef, form])

  // changed and not saved: what the page asks about before leaving. Not reset by a submit, so a
  // save that fails still keeps the question
  const isDirty = form.formState.isDirty
  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])

  const formRef = useRevealFormErrors(form, options.errorMessage)
  useEffect(() => {
    if (imageRefusal) {
      form.setError("image", { message: imageRefusal.imageError }, { shouldFocus: true })
    }
  }, [form, imageRefusal])

  return { form, formRef, initialOffAppCount }
}
