import { useState } from "react"
import { useRouter } from "@tanstack/react-router"

import type { Product } from "@/features/premium/api/premiumSchemas"
import { isStripeCheckoutUrl, type OpenCheckout } from "@/features/premium/lib/checkout"

declare module "@tanstack/react-router" {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- merges with the router's own
  interface HistoryState {
    /** The payment this entry of the history has already sent to Stripe, and whose it is. */
    openCheckout?: OpenCheckout & { viewerId: string; product: Product }
  }
}

/**
 * /platba starts a payment by itself, so the browser's Back from Stripe would start another one
 * and leave again. The entry of the history therefore remembers the payment it was left for.
 * Opening /platba anew is another entry without it and starts normally, in any window.
 */
export function useOpenCheckout(viewerId: string, product: Product) {
  const { history } = useRouter()
  // read once: what is remembered while leaving must not change the page being left
  const [returnedFrom] = useState((): OpenCheckout | undefined => {
    const open = history.location.state.openCheckout
    const isMine = open?.viewerId === viewerId && open.product === product
    return isMine && isStripeCheckoutUrl(open.url)
      ? { paymentId: open.paymentId, url: open.url }
      : undefined
  })
  const remember = (checkout: OpenCheckout) => {
    const { href, state } = history.location
    history.replace(
      href,
      { ...state, openCheckout: { ...checkout, viewerId, product } },
      { ignoreBlocker: true },
    )
    // the browser leaves right after this, the router would write it only later
    history.flush()
  }
  return { returnedFrom, remember }
}
