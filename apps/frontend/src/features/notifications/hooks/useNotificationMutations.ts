import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { notificationKeys } from "@/features/notifications/api/notificationsQueryOptions"
import {
  emailPreferencesSchema,
  type EmailGroup,
  type EmailPreferences,
} from "@/features/notifications/api/notificationsSchemas"

/**
 * Opening a row marks read all that is in it (#86). The click goes on to the detail at once; the list
 * and the bell catch up afterwards, also when the request fails (it is only marked again later).
 */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[]) =>
      api.post("notifications/read", { json: { ids } }).then(() => undefined),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all() }),
  })
}

/** „Označit vše jako přečtené“ (Figma C-07, C-07d). */
export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api.post("notifications/read-all").then(() => undefined),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all() }),
  })
}

/**
 * One e-mail switch (PO-13): it flips at once and saves on its own, no form to submit. A failure
 * puts it back; either way the switches are read again from the API afterwards.
 */
export function useSaveEmailPreference(viewerId: string) {
  const queryClient = useQueryClient()
  const key = notificationKeys.emailPreferences(viewerId)
  return useMutation({
    mutationFn: async ({ group, isOn }: { group: EmailGroup; isOn: boolean }) =>
      emailPreferencesSchema.parse(
        await api.patch("notifications/email-preferences", { json: { [group]: isOn } }).json(),
      ),
    onMutate: async ({ group, isOn }) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<EmailPreferences>(key)
      if (before) queryClient.setQueryData<EmailPreferences>(key, { ...before, [group]: isOn })
      return { before }
    },
    onError: (_error, _change, context) => {
      if (context?.before) queryClient.setQueryData(key, context.before)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}
