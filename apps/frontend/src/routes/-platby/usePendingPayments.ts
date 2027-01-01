import { useEffect, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useLocation } from "@tanstack/react-router"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { isPremiumEnabled } from "@/config/env"

import { partnersKeys } from "@/features/partners/api/partnersQueryOptions"
import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import { pendingPaymentsQueryOptions } from "@/features/premium/hooks/useCheckout"

/** What the app says when a payment left unfinished turns out paid. */
export const RECOVERED_MESSAGE = "Tvoje poslední platba je potvrzená."

type Viewer = { id: string; emailVerified: boolean; ageConfirmedAt?: string | null }

/**
 * Whoever paid at Stripe and closed the window before coming back still gets what was paid:
 * once signed in, the server looks at their own waiting payments and confirms only what Stripe
 * says is paid — a cancelled or unfinished one stays as it is. Then the plan and Najdi
 * parťáka's limit are read again and one calm sentence says so, once.
 *
 * Not for an account that can't pay yet (the API refuses it), and not when the page was opened
 * straight from Stripe: „Zaplaceno“ asks about that payment itself, and a cancelled return has
 * nothing to celebrate. A failure is silent: nothing was lost, the next visit asks again.
 */
export function usePendingPayments(
  viewer: Viewer | null | undefined,
  isEnabled = isPremiumEnabled,
) {
  const queryClient = useQueryClient()
  // how the page was opened, decided once: later navigation doesn't start the check
  const isReturnFromStripe = useLocation({
    select: (location) =>
      location.pathname.replace(/\/$/, "") === ROUTES.paid ||
      (location.search as Record<string, unknown>).platba === "zrusena",
  })
  const [isSkipped] = useState(isReturnFromStripe)
  const canPay = Boolean(viewer?.emailVerified && viewer.ageConfirmedAt)
  const pending = useQuery({
    ...pendingPaymentsQueryOptions(viewer?.id ?? ""),
    enabled: isEnabled && canPay && !isSkipped,
  })
  const paid = pending.data?.paid ?? 0
  const hasSaid = useRef(false)
  useEffect(() => {
    if (paid === 0 || hasSaid.current) return
    hasSaid.current = true
    void queryClient.invalidateQueries({ queryKey: premiumKeys.all() })
    // Plus raises the daily limit of Najdi parťáka
    void queryClient.invalidateQueries({ queryKey: partnersKeys.all() })
    toast(RECOVERED_MESSAGE, { id: "payment-recovered" })
  }, [paid, queryClient])
}
