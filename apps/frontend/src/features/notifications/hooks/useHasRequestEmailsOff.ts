import { useQuery } from "@tanstack/react-query"

import { emailPreferencesQueryOptions } from "@/features/notifications/api/notificationsQueryOptions"

/**
 * „Žádosti a přátelé“ is off in the viewer's settings (PO-13): no e-mail of a request or a sign-up
 * reaches the organizer, whatever the event's form says (QA-A289). False until the settings are
 * known, and for nobody signed in.
 */
export function useHasRequestEmailsOff(viewerId: string | undefined): boolean {
  const preferences = useQuery({
    ...emailPreferencesQueryOptions(viewerId ?? ""),
    enabled: Boolean(viewerId),
  })
  return preferences.data?.emailRequests === false
}
