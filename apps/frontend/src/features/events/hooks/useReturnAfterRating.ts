import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

/**
 * Where a saved rating leads (#367): back where the user came from — Moje › Proběhlé, where the
 * card now says „tvoje ★ N“, or the event's detail — also after a reload, which keeps the history.
 * Only with nothing in the app to go back to (the e-mail asking for a rating, #65, opened in a new
 * tab): Proběhlé, in place of the form, so going back doesn't open it again. The rating is saved
 * by then, so the way out passes the form's „Odejít bez uložení?“ (#332): the form only learns it
 * is saved after this, and the browser's back reaches the blocker later still.
 */
export function useReturnAfterRating(): () => void {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const navigate = useNavigate()
  return () => {
    if (canGoBack) {
      router.history.back({ ignoreBlocker: true })
    } else {
      void navigate({
        to: ROUTES.myEvents,
        search: { tab: "probehle" },
        replace: true,
        ignoreBlocker: true,
      })
    }
  }
}
