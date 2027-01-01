import { useEffect, useRef } from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"

import type { CheckoutOrigin } from "@/features/premium/api/checkoutSchemas"
import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { PremiumStatus, Product } from "@/features/premium/api/premiumSchemas"
import { usePay } from "@/features/premium/hooks/usePremiumMutations"
import { TEST_PAYMENT, type PlusProduct } from "@/features/premium/lib/premiumCopy"

import { PaymentForm } from "./PaymentForm"
import { PaymentLoadError } from "./PaymentLoadError"
import { PaymentStepSummary } from "./PaymentStepSummary"
import { StripeRedirect } from "./StripeRedirect"

const TITLES: Record<Product, string> = {
  plus: "Pořídit Plus",
  plus_year: "Pořídit Plus",
  topping: "Koupit topování",
  promotion: "Koupit promování",
}

type PaymentStepProps = {
  viewerId: string
  product: Product
  /** The event the dialog belongs to (#69, #104), sent with the payment as /platba does. */
  eventId?: string
  /** Where the dialog was opened: a payment at Stripe comes back there. The event, or /tarify. */
  origin?: CheckoutOrigin
  /** „←“: back to the step before (the offer, or the dialog's own choice). */
  onBack: () => void
  /** Paid with the simulated card: the payment, for „Zaplaceno“ to ask the server about. */
  onPaid: (paid: { paymentId: string; premium: PremiumStatus }) => void
  /** Plus without the offer before it: „Měsíčně / Ročně“ is picked here. */
  onPlusProductChange?: (product: PlusProduct) => void
}

/**
 * The payment inside the dialog (Figma T-04p, PO 7. 12.: nobody leaves the screen to pay): what
 * is bought in one line, its price and the one sentence that matters, then /platba's simulated
 * card. The title takes the focus when the step opens, so a screen reader hears where it is.
 */
export function PaymentStep({
  viewerId,
  product,
  eventId,
  origin = eventId ? "event" : "plans",
  onBack,
  onPaid,
  onPlusProductChange,
}: PaymentStepProps) {
  const plans = useQuery(plansQueryOptions())
  const status = useQuery(premiumStatusQueryOptions(viewerId))
  const plusValidUntil = status.data?.plan === "plus" ? status.data.plusValidUntil : null
  const { pay, paymentPlans, hasNewPrice, canCompare, onSimulated, isAtStripe, isGatewayPending } =
    usePay(viewerId, product, plans.data, eventId)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])

  return (
    <>
      <DialogHeader className="flex-row items-center gap-2">
        <Button
          variant="ghost"
          size="icon-lg"
          className="-ml-2"
          aria-label="Zpět"
          disabled={pay.isPending}
          onClick={onBack}
        >
          <ArrowLeft aria-hidden />
        </Button>
        <DialogTitle
          ref={title}
          tabIndex={-1}
          className="outline-none"
        >
          {TITLES[product]}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {isAtStripe ? "Testovací platba přes Stripe, nic se neplatí." : TEST_PAYMENT}
        </DialogDescription>
      </DialogHeader>
      {plans.isError ? (
        <PaymentLoadError
          message={plans.error.message}
          onRetry={() => void plans.refetch()}
        />
      ) : paymentPlans && !isGatewayPending ? (
        <>
          <PaymentStepSummary
            product={product}
            plans={paymentPlans}
            canCompare={canCompare}
            plusValidUntil={plusValidUntil}
            onPlusProductChange={onPlusProductChange}
            isPaying={pay.isPending || isAtStripe}
          />
          {isAtStripe ? (
            <StripeRedirect
              product={product}
              eventId={eventId}
              origin={origin}
              onSimulated={onSimulated}
            />
          ) : (
            <PaymentForm
              product={product}
              amount={paymentPlans.prices[product]}
              hasNewPrice={hasNewPrice}
              isPending={pay.isPending}
              onPay={async (card) => {
                const { payment, premium } = await pay.mutateAsync({
                  card,
                  amount: paymentPlans.prices[product],
                })
                onPaid({ paymentId: payment.id, premium })
              }}
            />
          )}
        </>
      ) : (
        <div
          aria-busy
          aria-label="Načítám platbu"
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}
    </>
  )
}
