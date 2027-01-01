import type { ReactElement, ReactNode, Ref } from "react"
import { useQuery } from "@tanstack/react-query"

import { activityTreeQueryOptions, localitiesQueryOptions } from "@/lib/catalog/catalogQueryOptions"
import { forgetLocality } from "@/lib/catalog/rememberedLocality"

import type { ProfileInput, SelfProfile } from "@/features/profile/api/profileSchemas"
import { useSaveProfile } from "@/features/profile/hooks/useProfileMutations"
import type { SaveProfile } from "@/features/profile/hooks/useSaveOnceReady"

import type { InterestChoice } from "./InterestsField"
import { ProfileEditor } from "./ProfileEditor"
import { ProfileError, ProfileLoading } from "./ProfileState"

/**
 * Údaje on /profil/upravit (Figma B-06, B-06d): photo, first name, surname and nickname (#346),
 * bio, who sees what, home locality
 * and interests. „Ukazovat mě v Najdi parťáka“ isn't here: it saves on its own (PO 29. 11.).
 */
function toSettings(profile: SelfProfile): ProfileInput {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    nickname: profile.nickname,
    bio: profile.bio ?? "",
    homeLocalityId: profile.homeLocality?.id ?? null,
    interestIds: profile.interests.map(({ id }) => id),
    photoVisibility: profile.visibility.photo,
    bioVisibility: profile.visibility.bio,
    pastEventsVisibility: profile.visibility.pastEvents,
  }
}

export function ProfileForm({
  profile,
  onSaved,
  interestChoice,
  onDirtyChange,
  saveRef,
  backToProfile,
}: {
  profile: SelfProfile
  backToProfile?: ReactElement
  onSaved?: () => Promise<void>
  /** Something not saved yet, for the page's useConfirmLeave (QA-A038). */
  onDirtyChange?: (isDirty: boolean) => void
  saveRef?: Ref<SaveProfile>
  /** The onboarding's picker by category (the route puts it in): PO 26. 11. */
  interestChoice: (choice: InterestChoice) => ReactNode
}) {
  const activities = useQuery(activityTreeQueryOptions())
  const localities = useQuery(localitiesQueryOptions())
  const save = useSaveProfile(profile.id, onSaved)
  if (activities.error || localities.error) {
    return (
      <ProfileError
        retry={() => {
          void activities.refetch()
          void localities.refetch()
        }}
      />
    )
  }
  if (!activities.data || !localities.data) return <ProfileLoading />

  return (
    <ProfileEditor
      initial={toSettings(profile)}
      photoKey={profile.photoKey}
      categories={activities.data}
      localities={localities.data}
      knownInterests={profile.interests}
      interestChoice={interestChoice}
      onDirtyChange={onDirtyChange}
      saveRef={saveRef}
      backToProfile={backToProfile}
      hasColumns
      onSave={async (settings, photo) => {
        const next = await save.mutateAsync(photo ? { settings, photo } : settings)
        // a new home is the latest wish: an older pick in this browser no longer hides it (QA-A236)
        if (next.homeLocality && next.homeLocality.id !== profile.homeLocality?.id) {
          forgetLocality()
        }
        return { settings: toSettings(next), photoKey: next.photoKey }
      }}
    />
  )
}
