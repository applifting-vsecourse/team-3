import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { NOTIFICATIONS_ROOT } from "@/lib/query-roots"

import { emailUnsubscribeSchema } from "@/features/notifications/api/notificationsSchemas"

const path = (token: string) => `email-unsubscribe/${encodeURIComponent(token)}`

/** Which e-mails the footer's link is for (QA-A059); nobody signed in needed. */
export const emailUnsubscribeQueryOptions = (token: string) =>
  queryOptions({
    queryKey: ["email-unsubscribe", token] as const,
    queryFn: async () => emailUnsubscribeSchema.parse(await api.get(path(token)).json()),
    // a link that doesn't work stays so
    retry: false,
  })

/** „Odhlásit“ (false) and „Vrátit“ (true). */
export function useSetEmailSubscription(token: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (isSubscribed: boolean) =>
      emailUnsubscribeSchema.parse(
        await (isSubscribed ? api.delete(path(token)) : api.post(path(token))).json(),
      ),
    onSuccess: (state) => {
      queryClient.setQueryData(emailUnsubscribeQueryOptions(token).queryKey, state)
      // the switches on /profil/nastaveni, if this browser has them
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_ROOT })
    },
  })
}
