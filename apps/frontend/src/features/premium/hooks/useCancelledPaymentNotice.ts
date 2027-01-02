import { useEffect } from "react"
import { useLocation, useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"

import { CANCELLED_MESSAGE } from "@/features/premium/lib/checkout"

/**
 * Back from Stripe without paying: the page the payment was started on opens with
 * `?platba=zrusena`. It says so once and takes the flag out of the address, so a reload or a
 * shared link doesn't repeat it. The flag changes nothing but this message.
 */
export function useCancelledPaymentNotice() {
  const navigate = useNavigate()
  const position = useLocation({
    select: (location): "top-center" | "bottom-right" | null => {
      const search = location.search as Record<string, unknown>
      if (search.platba !== "zrusena") return null
      // The reopened sheet has its buy buttons at the bottom, where a toast would cover them.
      return search.topovat === 1 || search.propagovat === 1 ? "top-center" : "bottom-right"
    },
  })
  useEffect(() => {
    if (!position) return
    // the id keeps it one toast when the effect runs twice in development
    toast(CANCELLED_MESSAGE, { id: "payment-cancelled", position })
    const withoutFlag = (previous: Record<string, unknown>) => ({ ...previous, platba: undefined })
    void navigate({ to: ".", search: withoutFlag as never, replace: true })
  }, [position, navigate])
}
