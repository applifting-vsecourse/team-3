import { useEffect, useImperativeHandle, type Ref } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"
import type { PhotoChange } from "@/features/profile/api/profileUpload"
import type { ProfileDraft } from "@/features/profile/lib/profileDraft"
import { editSchema, onboardingSchema } from "@/features/profile/lib/profileEditorSchema"
import { DEFAULT_VISIBILITY } from "@/features/profile/lib/profileSave"

import { useProfileSave } from "./useProfileSave"

type Options = {
  initial: ProfileInput
  draft?: ProfileDraft
  photoKey?: string | null
  /** In the onboarding only; it also requires a home. */
  onboarding?: { minimumInterests: number; onSkip: () => Promise<void> }
  onSave: (
    settings: ProfileInput,
    photo?: PhotoChange,
  ) => Promise<{ settings: ProfileInput; photoKey?: string | null } | void>
  onDirtyChange?: (isDirty: boolean) => void
  saveRef?: Ref<SaveProfile>
}

/** Saves the form from outside it; false when a field or the API refused. */
export type SaveProfile = () => Promise<boolean>

/** The editor's form with its rules, its saving and whether something isn't saved yet. */
export function useProfileEditor({
  initial,
  draft,
  photoKey,
  onboarding,
  onSave,
  onDirtyChange,
  saveRef,
}: Options) {
  const schema = onboarding
    ? onboardingSchema(initial.nickname, onboarding.minimumInterests)
    : editSchema(initial)
  const form = useForm<ProfileInput>({
    resolver: zodResolver(schema),
    defaultValues: { ...DEFAULT_VISIBILITY, ...initial, ...draft?.settings },
  })
  const saving = useProfileSave({
    form,
    onSave,
    onboarding,
    initialPhoto: draft?.photo,
    photoKey,
  })
  const values = useWatch({ control: form.control })
  // a changed field or a newly picked photo, not saved yet (QA-A038)
  const isDirty = form.formState.isDirty || saving.photo !== undefined
  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])
  useImperativeHandle(saveRef, () => async () => {
    let hasSaved = false
    await form.handleSubmit(async (settings) => {
      hasSaved = await saving.save(settings)
    })()
    return hasSaved
  })
  const isBusy = form.formState.isSubmitting || saving.isSaving
  return { form, values, saving, isBusy, isDirty }
}
