import { useEffect, useRef } from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"

import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { Plans, PremiumStatus, Product } from "@/features/premium/api/premiumSchemas"
import { PlusPeriodToggle } from "@/features/premium/components/plus/PlusPeriodToggle"
import { usePay } from "@/features/premium/hooks/usePremiumMutations"
import {
  formatPrice,
  isPlusProduct,
  plusMonthSentence,
  plusYearSavingLabel,
  PRODUCT_NAMES,
  promotionWhoSentence,
  toppingFirstSentence,
  type PlusProduct,
} from "@/features/premium/lib/premiumCopy"

import { PaymentForm } from "./PaymentForm"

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
  /** „←“: back to the step before (the offer, or the dialog's own choice). */
  onBack: () => void
  onPaid: (premium: PremiumStatus) => void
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
  onBack,
  onPaid,
  onPlusProductChange,
}: PaymentStepProps) {
  const plans = useQuery(plansQueryOptions())
  const status = useQuery(premiumStatusQueryOptions(viewerId))
  const plusValidUntil = status.data?.plan === "plus" ? status.data.plusValidUntil : null
  const pay = usePay(viewerId, product, eventId)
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
          Simulovaná platba kartou, nic se neplatí.
        </DialogDescription>
      </DialogHeader>
      {plans.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Platbu se nepodařilo načíst</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{plans.error.message}</span>
            <Button
              variant="outline"
              size="lg"
              onClick={() => void plans.refetch()}
            >
              <RefreshCw aria-hidden />
              Zkusit znovu
            </Button>
          </AlertDescription>
        </Alert>
      ) : plans.data ? (
        <>
          <Summary
            product={product}
            plans={plans.data}
            plusValidUntil={plusValidUntil}
            onPlusProductChange={onPlusProductChange}
            isPaying={pay.isPending}
          />
          <PaymentForm
            amount={plans.data.prices[product]}
            isPending={pay.isPending}
            onPay={async (card) => onPaid((await pay.mutateAsync(card)).premium)}
          />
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

function Summary({
  product,
  plans,
  plusValidUntil,
  onPlusProductChange,
  isPaying,
}: {
  product: Product
  plans: Plans
  plusValidUntil: Date | null
  onPlusProductChange?: (product: PlusProduct) => void
  /** While paying the period stays as it is: the payment is for the one picked (review #727, as #669 on /platba). */
  isPaying: boolean
}) {
  const sentence = isPlusProduct(product)
    ? plusMonthSentence(plusValidUntil, product)
    : product === "promotion"
      ? promotionWhoSentence(plans.promotionRadiusKm)
      : toppingFirstSentence(plans.toppingDays)
  return (
    <div className="flex flex-col gap-2">
      {isPlusProduct(product) && onPlusProductChange ? (
        <PlusPeriodToggle
          value={product}
          onChange={onPlusProductChange}
          saving={plusYearSavingLabel(plans.prices)}
          yearPrice={formatPrice(plans.prices.plus_year)}
          isDisabled={isPaying}
        />
      ) : null}
      <p className="type-card-heading">{PRODUCT_NAMES[product]}</p>
      <p className="type-feature">
        {formatPrice(plans.prices[product])}
        {product === "plus" ? <span className="text-body font-normal"> / měsíc</span> : null}
        {product === "plus_year" ? <span className="text-body font-normal"> / rok</span> : null}
      </p>
      <p className="text-body">{sentence}.</p>
    </div>
  )
}
