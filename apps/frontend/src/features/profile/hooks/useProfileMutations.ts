import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { profileKeys } from "@/features/profile/api/profileQueryOptions"
import { profileSchema, type ProfileInput } from "@/features/profile/api/profileSchemas"

export function useSaveProfile(viewerId: string, onSaved?: () => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: ProfileInput) =>
      profileSchema.parse(await api.patch("me/profile", { json: input }).json()),
    onSuccess: async (profile) => {
      queryClient.setQueryData(profileKeys.self(viewerId), profile)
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
