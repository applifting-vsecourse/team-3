import { useEffect, useRef } from "react"
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query"
import { useLocation } from "@tanstack/react-router"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { isPremiumEnabled } from "@/config/env"

import { partnersKeys } from "@/features/partners/api/partnersQueryOptions"
import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import { pendingPaymentsQueryOptions, SETTLE_KEY } from "@/features/premium/hooks/useCheckout"

/** What the app says when a payment left unfinished turns out paid. */
export const RECOVERED_MESSAGE = "Tvoje dřívější platba je potvrzená."

/**
 * „Platba se nedokončila“ goes first and alone: on a phone the later toast covers the earlier
 * one, and „potvrzená“ over it would read as if the cancelled payment had gone through.
 */
export const AFTER_CANCELLED_MS = 5000

type Viewer = { id: string; emailVerified: boolean; ageConfirmedAt?: string | null }

/**
 * Whoever paid at Stripe and closed the window before coming back still gets what was paid:
 * once signed in, the server looks at their own waiting payments and confirms only what Stripe
 * says is paid — a cancelled or unfinished one stays as it is. Then the plan and Najdi
 * parťáka's limit are read again and one calm sentence says so, once.
 *
 * Not for an account that can't pay yet (the API refuses it), and not during a return from
 * Stripe: „Zaplaceno“ asks about that payment itself. An earlier payment can still be waiting
 * behind it, so the check is only put off until the payer leaves that page and its last
 * question is answered; the two never ask about one payment at once. A failure is silent:
 * nothing was lost, the next visit asks again.
 */
export function usePendingPayments(
  viewer: Viewer | null | undefined,
  isEnabled = isPremiumEnabled,
) {
  const queryClient = useQueryClient()
  const isOnPaid = useLocation({
    select: (location) => location.pathname.replace(/\/$/, "") === ROUTES.paid,
  })
  const isCancelled = useLocation({
    select: (location) => (location.search as Record<string, unknown>).platba === "zrusena",
  })
  const hasCancelled = useRef(false)
  useEffect(() => {
    if (isCancelled) hasCancelled.current = true
  }, [isCancelled])
  const isSettling = useIsFetching({ queryKey: SETTLE_KEY }) > 0
  const canPay = Boolean(viewer?.emailVerified && viewer.ageConfirmedAt)
  const pending = useQuery({
    ...pendingPaymentsQueryOptions(viewer?.id ?? ""),
    enabled: isEnabled && canPay && !isOnPaid && !isCancelled && !isSettling,
  })
  const paid = pending.data?.paid ?? 0
  const hasSaid = useRef(false)
  useEffect(() => {
    if (paid === 0 || hasSaid.current) return
    void queryClient.invalidateQueries({ queryKey: premiumKeys.all() })
    // Plus raises the daily limit of Najdi parťáka
    void queryClient.invalidateQueries({ queryKey: partnersKeys.all() })
    const say = () => {
      hasSaid.current = true
      toast(RECOVERED_MESSAGE, { id: "payment-recovered" })
    }
    if (!hasCancelled.current) return say()
    const timer = setTimeout(say, AFTER_CANCELLED_MS)
    return () => clearTimeout(timer)
  }, [paid, queryClient])
}
