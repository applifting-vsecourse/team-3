import { useRef, useState } from "react"
import type { UseFormReturn } from "react-hook-form"

import { apiErrorCode } from "@/lib/api-client"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"
import type { PhotoChange } from "@/features/profile/api/profileUpload"
import { DEFAULT_VISIBILITY, profileChanges, saveErrorOf } from "@/features/profile/lib/profileSave"

type Saved = { settings: ProfileInput; photoKey?: string | null }

type Options = {
  form: UseFormReturn<ProfileInput>
  onSave: (settings: ProfileInput, photo?: PhotoChange) => Promise<Saved | void>
  /** undefined on /profil/upravit; `onSkip` is the wizard's „Teď ne“ */
  onboarding?: { onSkip: () => Promise<void> }
  initialPhoto?: PhotoChange
  photoKey?: string | null
}

/**
 * Saving the profile editor: the picked photo, what is saved, and where a refusal is said. One
 * save at a time; a second click while it runs does nothing. `save` says whether it went through.
 */
export function useProfileSave({ form, onSave, onboarding, initialPhoto, photoKey }: Options) {
  const [photo, setPhoto] = useState(initialPhoto)
  const [savedPhoto, setSavedPhoto] = useState(photoKey)
  const [errorMessage, setErrorMessage] = useState<string>()
  const [photoError, setPhotoError] = useState<string>()
  const [isSaved, setSaved] = useState(false)
  const [isSaving, setSaving] = useState(false)
  const isPending = useRef(false)

  async function once(run: () => Promise<boolean>) {
    if (isPending.current) return false
    isPending.current = true
    setSaving(true)
    setErrorMessage(undefined)
    try {
      return await run()
    } finally {
      isPending.current = false
      setSaving(false)
    }
  }

  const save = (values: ProfileInput) =>
    once(async () => {
      setPhotoError(undefined)
      setSaved(false)
      try {
        const next = await onSave(
          profileChanges(values, (field) => form.getFieldState(field).isDirty, Boolean(onboarding)),
          photo,
        )
        if (next) {
          form.reset({ ...DEFAULT_VISIBILITY, ...next.settings })
          setSavedPhoto(next.photoKey)
          setPhoto(undefined)
          setSaved(true)
        }
        return true
      } catch (error) {
        const refusal = saveErrorOf(
          apiErrorCode(error),
          error instanceof Error ? error.message : "Profil se nepodařilo uložit.",
        )
        if (refusal.at === "field") {
          form.setError(refusal.field, { message: refusal.message }, { shouldFocus: true })
        } else if (refusal.at === "photo") {
          setPhotoError(refusal.message)
          setErrorMessage(refusal.buttonMessage)
        } else setErrorMessage(refusal.message)
        return false
      }
    })

  const skip = () =>
    once(async () => {
      if (!onboarding) return false
      try {
        await onboarding.onSkip()
        return true
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "Předvolby se nepodařilo uložit.")
        return false
      }
    })

  return {
    photo,
    savedPhoto,
    errorMessage,
    photoError,
    isSaved,
    clearSaved: () => setSaved(false),
    isSaving,
    save,
    skip,
    changePhoto: (value: PhotoChange | undefined) => {
      setPhoto(value)
      setSaved(false)
      setPhotoError(undefined)
    },
  }
}
