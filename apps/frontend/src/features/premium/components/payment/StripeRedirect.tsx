import { useEffect, useRef, useState } from "react"
import { Loader2, RefreshCw } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

import type { CheckoutOrigin } from "@/features/premium/api/checkoutSchemas"
import type { Product } from "@/features/premium/api/premiumSchemas"
import { useStartCheckout, type PendingPayment } from "@/features/premium/hooks/useCheckout"
import type { OpenCheckout } from "@/features/premium/lib/checkout"

import { StripeReturned } from "./StripeReturned"

type StripeRedirectProps = {
  product: Product
  eventId?: string
  origin: CheckoutOrigin
  /** Stripe isn't there: the caller shows the simulated card for the payment already made. */
  onSimulated: (payment: PendingPayment) => void
  /** The payment this page was already left for: it is offered again instead of a new one. */
  returnedFrom?: OpenCheckout
  /** Called right before the browser leaves for Stripe. */
  onRedirect?: (checkout: OpenCheckout) => void
}

/**
 * In place of the simulated card form: the payment starts by itself and the browser goes to
 * Stripe's test page, so „Pořídit Plus“ and „Koupit 1…“ need no second click. It starts once;
 * only a failed start offers „Zkusit znovu“, which makes a new payment. An answer that comes
 * after the step was left (back, the dialog closed, another page) sends the payer nowhere.
 * Back from Stripe never starts another payment (`StripeReturned`).
 */
export function StripeRedirect({
  product,
  eventId,
  origin,
  onSimulated,
  returnedFrom,
  onRedirect,
}: StripeRedirectProps) {
  const { mutate, isError } = useStartCheckout()
  const hasStarted = useRef(false)
  const isOnScreen = useRef(false)
  const leftFor = useRef(returnedFrom)
  const [returned, setReturned] = useState(returnedFrom)
  useEffect(() => {
    isOnScreen.current = true
    return () => {
      isOnScreen.current = false
    }
  }, [])
  useEffect(() => {
    // the browser can bring the page back as it was left, still „Přesměrovávám…“
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setReturned(leftFor.current)
    }
    window.addEventListener("pageshow", onPageShow)
    return () => window.removeEventListener("pageshow", onPageShow)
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
          if (result.kind === "simulated") return onSimulated(result.payment)
          const checkout = { paymentId: result.paymentId, url: result.url }
          leftFor.current = checkout
          onRedirect?.(checkout)
          window.location.assign(checkout.url)
        },
      },
    )
  }
  // once per step, also when the effect runs twice in development
  const startOnce = useRef(start)
  useEffect(() => {
    if (!leftFor.current) startOnce.current()
  }, [])

  if (returned) {
    return (
      <StripeReturned
        paymentId={returned.paymentId}
        origin={origin}
        onContinue={() => window.location.assign(returned.url)}
      />
    )
  }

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
