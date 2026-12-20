import type { ProfileInput } from "@/features/profile/api/profileSchemas"

/** What a profile shows until its owner chooses (the database's defaults). */
export const DEFAULT_VISIBILITY = {
  photoVisibility: "everyone",
  bioVisibility: "everyone",
  pastEventsVisibility: "friends",
} as const satisfies Partial<ProfileInput>

/**
 * What a save sends: an untouched field keeps what the server has. The name parts go only when
 * changed (a one-word name keeps no surname). The onboarding always sends the bio and who sees
 * what: a choice brought back after „Zpět“ is the form's starting value, not a change, and would
 * be dropped (QA-A359).
 */
export function profileChanges(
  {
    firstName,
    lastName,
    bio,
    photoVisibility,
    bioVisibility,
    pastEventsVisibility,
    ...always
  }: ProfileInput,
  isChanged: (field: keyof ProfileInput) => boolean,
  isOnboarding: boolean,
): ProfileInput {
  const sent = (field: keyof ProfileInput) => isOnboarding || isChanged(field)
  return {
    ...always,
    ...(isChanged("firstName") ? { firstName } : {}),
    ...(isChanged("lastName") ? { lastName } : {}),
    ...(sent("bio") ? { bio } : {}),
    ...(sent("photoVisibility") ? { photoVisibility } : {}),
    ...(sent("bioVisibility") ? { bioVisibility } : {}),
    ...(sent("pastEventsVisibility") ? { pastEventsVisibility } : {}),
  }
}

const FIELD_OF_ERROR: Partial<Record<string, keyof ProfileInput>> = {
  // the API says which, the first name or the surname
  INVALID_NAME: "firstName",
  INVALID_LAST_NAME: "lastName",
  INVALID_NICKNAME: "nickname",
  UNKNOWN_LOCALITY: "homeLocalityId",
  // a new home at most three times a day
  HOME_LOCALITY_CHANGE_LIMIT: "homeLocalityId",
  UNKNOWN_ACTIVITY: "interestIds",
}

/** Where a refused save is said: at its field, at the photo and the button, or at the button. */
export type SaveError =
  | { at: "field"; field: keyof ProfileInput; message: string }
  | { at: "photo"; message: string; buttonMessage: string }
  | { at: "button"; message: string }

export function saveErrorOf(code: string | undefined, message: string): SaveError {
  const field = code ? FIELD_OF_ERROR[code] : undefined
  if (field) return { at: "field", field, message }
  if (code === "INVALID_PHOTO") {
    // nothing was saved: said at the button too, the photo field may be far above (QA-A195)
    return {
      at: "photo",
      message,
      buttonMessage: `Profil se neuložil, fotku nejde použít. ${message}`,
    }
  }
  return { at: "button", message }
}
