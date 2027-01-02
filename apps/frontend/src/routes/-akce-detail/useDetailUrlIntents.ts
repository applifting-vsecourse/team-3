import { useEffect, useRef } from "react"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { isPremiumEnabled } from "@/config/env"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { freedPlaceRule, WAITING_TOAST } from "@/features/events/lib/waitlistText"
import { toppingSignInFrom, type EventDetailSearch } from "@/features/premium/lib/premiumSearch"

type Options = {
  eventId: string
  /** undefined while the session loads, null for a visitor */
  viewerId: string | null | undefined
  event: EventDetail | undefined
  isSignInRequired: boolean
  search: EventDetailSearch
  joinWaitlist: () => Promise<unknown>
}

/**
 * What the address asks the detail to do once: sign in first (a members-only event, or the
 * organizer's e-mail opening the topping dialog), and join the waitlist after signing in from
 * „Čekat na místo“.
 */
export function useDetailUrlIntents({
  eventId,
  viewerId,
  event,
  isSignInRequired,
  search,
  joinWaitlist,
}: Options): void {
  const navigate = useNavigate()
  const { topovat, propagovat, cekat } = search

  // Once, from an effect, and back to the event's own path: while the login loads this page is
  // still mounted with the login's location, so a `from` taken from the location (or a
  // <Navigate> rendered on every pass) kept sending the visitor to a login of the login.
  const toppingFrom = toppingSignInFrom({
    eventId,
    topovat,
    propagovat,
    viewerId,
    isEnabled: isPremiumEnabled,
  })
  const signInTo = toppingFrom ?? (isSignInRequired ? `/akce/${encodeURIComponent(eventId)}` : null)
  useEffect(() => {
    if (signInTo) {
      void navigate({ to: ROUTES.login, search: { from: signInTo }, replace: true })
    }
  }, [signInTo, navigate])

  // On the waitlist once, then the address forgets it; a place freed meanwhile leaves „Přijdu“
  // to them instead
  const hasWaitIntentRun = useRef(false)
  useEffect(() => {
    if (cekat !== 1 || !viewerId || !event || hasWaitIntentRun.current) return
    hasWaitIntentRun.current = true
    void navigate({
      to: ".",
      search: (prev: EventDetailSearch) => ({ ...prev, cekat: undefined }),
      replace: true,
      hash: true,
      resetScroll: false,
      hashScrollIntoView: false,
    })
    if (event.isFull && !event.isOnWaitlist && event.myParticipation === null) {
      joinWaitlist().then(
        () => toast.success(WAITING_TOAST[freedPlaceRule(event)]),
        (waitError: Error) => toast.error(waitError.message),
      )
    }
  }, [cekat, viewerId, event, navigate, joinWaitlist])
}
