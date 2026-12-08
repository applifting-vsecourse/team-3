import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { authKeys } from "@/lib/auth-keys"
import { UPLOAD_TIMEOUT_MS } from "@/lib/image"

import { profileKeys } from "@/features/profile/api/profileQueryOptions"
import { profileSchema, type ProfileInput } from "@/features/profile/api/profileSchemas"
import { profileUpload, type PhotoChange } from "@/features/profile/api/profileUpload"

/** The part of the session the profile changes; the auth feature's type can't be imported here. */
type SessionNames = { user: { id: string; name: string; nickname: string } } | null

export function useSaveProfile(viewerId: string, onSaved?: () => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: ProfileInput | { settings: ProfileInput; photo: PhotoChange }) => {
      const request =
        "photo" in input
          ? api.patch("me/profile/details", {
              body: profileUpload(input.settings, input.photo),
              // with the photo: as long as an upload may take (QA-A192)
              timeout: UPLOAD_TIMEOUT_MS,
            })
          : api.patch("me/profile", { json: input })
      return profileSchema.parse(await request.json())
    },
    onSuccess: async (profile) => {
      queryClient.setQueryData(profileKeys.self(viewerId), profile)
      // #346: the header and the onboarding read the name and the nickname from the session
      queryClient.setQueryData<SessionNames>(authKeys.session(), (session) =>
        session?.user.id === viewerId
          ? {
              ...session,
              user: { ...session.user, name: profile.name, nickname: profile.nickname },
            }
          : session,
      )
      await queryClient.invalidateQueries({ queryKey: profileKeys.overview(viewerId) })
      await onSaved?.()
    },
  })
}

/**
 * „Ukazovat mě v Najdi parťáka“ (PO 29. 11.): a switch takes effect at once, so it saves on its
 * own and never through „Uložit změny“ — the form keeps no copy that a later save would put back.
 * It sends the value, not „toggle“, so a retry or a second tab can't flip it the wrong way.
 */
export function useSavePartnerVisibility(viewerId: string, onSaved?: () => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (isDiscoverable: boolean) =>
      profileSchema.parse(
        await api.patch("me/profile", { json: { partnerDiscoverable: isDiscoverable } }).json(),
      ),
    onSuccess: async (profile) => {
      queryClient.setQueryData(profileKeys.self(viewerId), profile)
      await onSaved?.()
    },
  })
}
