import type { ProfileInput } from "@/features/profile/api/profileSchemas"
import type { PhotoChange } from "@/features/profile/api/profileUpload"

/** What was changed before the first save, to bring back after „Zpět“. */
export type ProfileDraft = { settings: Partial<ProfileInput>; photo?: PhotoChange }

export function collectDraft(
  base: ProfileInput,
  values: ProfileInput,
  photo?: PhotoChange,
): ProfileDraft {
  const settings: Partial<ProfileInput> = Object.fromEntries(
    Object.entries(values).filter(
      ([key, value]) => JSON.stringify(base[key as keyof ProfileInput]) !== JSON.stringify(value),
    ),
  )
  return { settings, photo }
}
