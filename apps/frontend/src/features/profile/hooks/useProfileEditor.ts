import { useEffect, useImperativeHandle, useState, type Ref } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"
import type { PhotoChange } from "@/features/profile/api/profileUpload"
import type { ProfileDraft } from "@/features/profile/lib/profileDraft"
import { editSchema, onboardingSchema } from "@/features/profile/lib/profileEditorSchema"
import { DEFAULT_VISIBILITY } from "@/features/profile/lib/profileSave"

import { useProfileSave } from "./useProfileSave"
import { useSaveOnceReady, type SaveProfile } from "./useSaveOnceReady"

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
  // a picked photo still being made ready: saving now would leave it out (review #704)
  const [isPreparingPhoto, setPreparingPhoto] = useState(false)
  const values = useWatch({ control: form.control })
  // a changed field or a newly picked photo, also one not ready yet, not saved (QA-A038)
  const isDirty = form.formState.isDirty || saving.photo !== undefined || isPreparingPhoto
  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])
  const save = async () => {
    let hasSaved = false
    await form.handleSubmit(async (settings) => {
      hasSaved = await saving.save(settings)
    })()
    return hasSaved
  }
  const saveOnceReady = useSaveOnceReady({ save, photo: saving.photo, isPreparingPhoto })
  useImperativeHandle(saveRef, () => saveOnceReady)
  const isBusy = form.formState.isSubmitting || saving.isSaving
  return { form, values, saving, isBusy, isDirty, isPreparingPhoto, setPreparingPhoto }
}
