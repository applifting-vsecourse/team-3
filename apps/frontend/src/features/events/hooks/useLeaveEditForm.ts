import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

/**
 * Where a saved edit of an event goes (#37), so the saved form isn't left
 * behind „Zpět“. With history in the app: back to the previous entry — usually
 * the detail the edit was opened from, but whatever the user visited last.
 * Opened from a link, with nothing to go back to: the event's detail replaces
 * the form, where the form's back link leads too — its management is part of
 * the detail (#557).
 */
export function useLeaveEditForm(eventId: string) {
  const router = useRouter()
  const navigate = useNavigate()
  const canGoBack = useCanGoBack()
  return () => {
    if (canGoBack) {
      // saved: nothing left to ask about (QA-A038)
      router.history.back({ ignoreBlocker: true })
    } else {
      void navigate({
        to: ROUTES.eventDetail,
        params: { eventId },
        replace: true,
        ignoreBlocker: true,
      })
    }
  }
}
