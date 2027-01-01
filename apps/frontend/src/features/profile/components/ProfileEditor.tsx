import type { ReactElement, ReactNode, Ref } from "react"

import { Form } from "@/components/ui/form"
import type { ActivityCategory, Locality } from "@/lib/catalog/catalogSchemas"
import { cn } from "@/lib/utils"

import { type ProfileInput } from "@/features/profile/api/profileSchemas"
import type { PhotoChange } from "@/features/profile/api/profileUpload"
import { useProfileEditor } from "@/features/profile/hooks/useProfileEditor"
import type { SaveProfile } from "@/features/profile/hooks/useSaveOnceReady"
import { collectDraft, type ProfileDraft } from "@/features/profile/lib/profileDraft"
import { DEFAULT_VISIBILITY } from "@/features/profile/lib/profileSave"

import { HomeLocalityField } from "./HomeLocalityField"
import { InterestsField, type InterestChoice } from "./InterestsField"
import { ProfileEditorFooter } from "./ProfileEditorFooter"
import { ProfileIdentityFields } from "./ProfileIdentityFields"
import { ProfilePhotoField } from "./ProfilePhotoField"
import { ProfileVisibilityFields } from "./ProfileVisibilityFields"

export type BioEditor = {
  bio: string
  name: string
  activityNames: string[]
  localityName?: string
  isDisabled: boolean
  apply: (bio: string) => void
}

export type ProfileEditorProps = {
  initial: ProfileInput
  draft?: ProfileDraft
  photoKey?: string | null
  categories: ActivityCategory[]
  localities: Locality[]
  knownInterests?: { id: string; name: string }[]
  /** The onboarding's picker by category in place of the search (PO 26. 11.); /profil/upravit puts it in. */
  interestChoice?: (choice: InterestChoice) => ReactNode
  onSave: (
    settings: ProfileInput,
    photo?: PhotoChange,
  ) => Promise<{ settings: ProfileInput; photoKey?: string | null } | void>
  /**
   * /profil/upravit on desktop (Figma B-06d, N53): who I am on the left, what others see on the
   * right, so the form doesn't leave half the page empty; the wizard's dialog stays one column.
   */
  hasColumns?: boolean
  /** Whether something isn't saved yet (a field or a picked photo), for useConfirmLeave (QA-A038). */
  onDirtyChange?: (isDirty: boolean) => void
  /** For „Uložit a odejít“ in the page's ConfirmLeaveDialog. */
  saveRef?: Ref<SaveProfile>
  backToProfile?: ReactElement
  onboarding?: {
    minimumInterests: number
    onBack: (draft: ProfileDraft) => void
    onSkip: () => Promise<void>
    renderBioSuggestion: (editor: BioEditor) => ReactNode
  }
}

export function ProfileEditor({
  initial,
  draft,
  photoKey,
  categories,
  localities,
  knownInterests = [],
  interestChoice,
  onSave,
  hasColumns = false,
  onDirtyChange,
  saveRef,
  backToProfile,
  onboarding,
}: ProfileEditorProps) {
  const { form, formRef, values, saving, isBusy, isDirty, ...photo } = useProfileEditor({
    initial,
    draft,
    photoKey,
    onboarding,
    onSave,
    onDirtyChange,
    saveRef,
  })
  const allActivities = categories.flatMap(({ activities }) => activities)
  const interestName = (id: string) =>
    allActivities.find((activity) => activity.id === id)?.name ??
    knownInterests.find((activity) => activity.id === id)?.name
  return (
    <Form {...form}>
      <form
        ref={formRef}
        noValidate
        onSubmit={(event) => void form.handleSubmit(saving.save)(event)}
        className="space-y-6"
      >
        <fieldset
          disabled={isBusy}
          className={cn(
            "min-w-0 space-y-5",
            hasColumns && "md:grid md:grid-cols-2 md:space-y-0 md:gap-x-16 md:gap-y-8",
          )}
        >
          {/* who I am */}
          <div className="min-w-0 space-y-5">
            <ProfilePhotoField
              name={values.nickname ?? initial.nickname}
              photoKey={saving.savedPhoto}
              value={saving.photo}
              isDisabled={isBusy}
              error={saving.photoError}
              onChange={saving.changePhoto}
              onPreparingChange={(isPreparing) => {
                if (isPreparing) saving.clearSaved()
                photo.setPreparingPhoto(isPreparing)
              }}
              onProblemChange={photo.setPhotoProblem}
            />
            <ProfileIdentityFields
              control={form.control}
              hasFullName={!onboarding}
            />
            {onboarding?.renderBioSuggestion({
              bio: values.bio ?? "",
              name: values.nickname?.trim() ?? initial.nickname,
              activityNames: (values.interestIds ?? []).flatMap((id) => interestName(id) ?? []),
              localityName: localities.find(({ id }) => id === values.homeLocalityId)?.name,
              isDisabled: isBusy,
              apply: (bio) =>
                form.setValue("bio", bio, { shouldDirty: true, shouldValidate: true }),
            })}
          </div>
          {/* what the others see of it */}
          <div className="min-w-0 space-y-5">
            <ProfileVisibilityFields
              control={form.control}
              isDisabled={isBusy}
            />
            <HomeLocalityField
              control={form.control}
              localities={localities}
              isDisabled={isBusy}
              canClear={!onboarding}
            />
          </div>
          {/* the interests' picker by category is as tall as both columns: across the page,
              so its tiles use the width and nothing stays empty beside it (DESIGN.md › Layout) */}
          <div className={cn("min-w-0 space-y-5", hasColumns && "md:col-span-2")}>
            <InterestsField
              control={form.control}
              categories={categories}
              nameOf={interestName}
              interestChoice={interestChoice}
              isDisabled={isBusy}
            />
          </div>
        </fieldset>
        <ProfileEditorFooter
          errorMessage={saving.errorMessage}
          backToProfile={backToProfile}
          isSaved={saving.isSaved && !isDirty}
          isBusy={isBusy}
          isDirty={isDirty}
          isPreparingPhoto={photo.isPreparingPhoto}
          onboarding={
            onboarding && {
              onBack: () =>
                onboarding.onBack(
                  collectDraft(
                    { ...DEFAULT_VISIBILITY, ...initial },
                    form.getValues(),
                    saving.photo,
                  ),
                ),
              onSkip: () => void saving.skip(),
            }
          }
        />
      </form>
    </Form>
  )
}
