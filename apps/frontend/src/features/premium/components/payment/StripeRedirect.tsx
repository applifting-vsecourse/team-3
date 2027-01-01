import { useEffect, useRef } from "react"
import { Loader2, RefreshCw } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

import type { CheckoutOrigin } from "@/features/premium/api/checkoutSchemas"
import type { Product } from "@/features/premium/api/premiumSchemas"
import { useStartCheckout, type PendingPayment } from "@/features/premium/hooks/useCheckout"

type StripeRedirectProps = {
  product: Product
  eventId?: string
  origin: CheckoutOrigin
  /** Stripe isn't there: the caller shows the simulated card for the payment already made. */
  onSimulated: (payment: PendingPayment) => void
}

/**
 * In place of the simulated card form: the payment starts by itself and the browser goes to
 * Stripe's test page, so „Pořídit Plus“ and „Koupit 1…“ need no second click. It starts once;
 * only a failed start offers „Zkusit znovu“, which makes a new payment. An answer that comes
 * after the step was left (back, the dialog closed, another page) sends the payer nowhere.
 */
export function StripeRedirect({ product, eventId, origin, onSimulated }: StripeRedirectProps) {
  const { mutate, isError } = useStartCheckout()
  const hasStarted = useRef(false)
  const isOnScreen = useRef(false)
  useEffect(() => {
    isOnScreen.current = true
    return () => {
      isOnScreen.current = false
    }
  }, [])
  const start = () => {
    // A retry can be clicked again before the loading state replaces the button.
    if (hasStarted.current) return
    hasStarted.current = true
    mutate(
      { product, eventId, origin },
      {
        onError: () => {
          hasStarted.current = false
        },
        onSuccess: (result) => {
          if (!isOnScreen.current) return
          if (result.kind === "redirect") window.location.assign(result.url)
          else onSimulated(result.payment)
        },
      },
    )
  }
  // once per step, also when the effect runs twice in development
  const startOnce = useRef(start)
  useEffect(() => {
    startOnce.current()
  }, [])

  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>Platbu se nepodařilo zahájit. Nic jsme ti nestrhli.</span>
          <Button
            variant="outline"
            size="lg"
            onClick={start}
          >
            <RefreshCw aria-hidden />
            Zkusit znovu
          </Button>
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <div
      role="status"
      className="flex flex-col gap-2"
    >
      <p className="flex items-center gap-2 font-medium">
        <Loader2
          aria-hidden
          className="size-4 motion-safe:animate-spin"
        />
        Přesměrovávám na platbu…
      </p>
      <p className="text-sm text-muted-foreground">
        Platí se na stránce Stripe v testovacím režimu. Žádné peníze se nestrhnou.
      </p>
    </div>
  )
}
