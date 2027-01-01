import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"

import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { PremiumStatus, Product } from "@/features/premium/api/premiumSchemas"
import { PlusOfferStep } from "@/features/premium/components/plus/PlusOfferStep"
import {
  isPlusProduct,
  plusIntroSentence,
  type PlusDialogContext,
  type PlusProduct,
} from "@/features/premium/lib/premiumCopy"

import { PaidStep } from "./PaidStep"
import { PaymentStep } from "./PaymentStep"

/**
 * Where a purchase inside a dialog is (Figma T-04 → T-04p → T-04z): the offer of Plus, the
 * payment — `back` is the step „←“ returns to, null for the dialog's own choice before it — and
 * paid.
 */
export type PurchaseStep =
  | { kind: "offer"; product: PlusProduct }
  | { kind: "pay"; product: Product; back: PurchaseStep | null }
  | { kind: "paid"; product: Product; premium: PremiumStatus }

type PurchaseStepsProps = {
  viewerId: string
  step: PurchaseStep
  /** null: out of the purchase, back to the dialog's own content (the topping's choice). */
  onStepChange: (step: PurchaseStep | null) => void
  context: PlusDialogContext
  eventId?: string
  /** After paying: what the plan changes elsewhere is refreshed by the page. */
  onPaid?: () => void
  /** The way on after paying (PaidStep). */
  continueLabel?: string
  onContinue?: () => void
  /** „Všechny tarify“ in a new tab: a form under the dialog would be lost. */
  isPlansInNewTab?: boolean
}

/**
 * One purchase inside a dialog, the same in the topping and promotion dialog and in the
 * HobbyHub Plus dialog (PO 7. 12.: the screen stays where it was). /platba stays for the way from
 * the profile and /tarify.
 */
export function PurchaseSteps({
  viewerId,
  step,
  onStepChange,
  context,
  eventId,
  onPaid,
  continueLabel,
  onContinue,
  isPlansInNewTab = false,
}: PurchaseStepsProps) {
  const plans = useQuery(plansQueryOptions())
  const status = useQuery(premiumStatusQueryOptions(viewerId))

  if (step.kind === "paid") {
    return (
      <PaidStep
        product={step.product}
        premium={step.premium}
        continueLabel={continueLabel}
        onContinue={onContinue}
      />
    )
  }

  if (step.kind === "pay") {
    return (
      <PaymentStep
        // a month and a year of Plus are one step: the focus stays on „Měsíčně / Ročně“
        key={isPlusProduct(step.product) ? "plus" : step.product}
        viewerId={viewerId}
        product={step.product}
        eventId={eventId}
        onBack={() => onStepChange(step.back)}
        onPaid={(premium) => {
          onPaid?.()
          onStepChange({ kind: "paid", product: step.product, premium })
        }}
        // Plus picked straight from the dialog's choice: the period is picked here
        onPlusProductChange={
          step.back === null && isPlusProduct(step.product)
            ? (product) => onStepChange({ ...step, product })
            : undefined
        }
      />
    )
  }

  if (plans.isError) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>HobbyHub Plus</DialogTitle>
          <DialogDescription className="sr-only">Tarif se nepodařilo načíst.</DialogDescription>
        </DialogHeader>
        <Alert variant="destructive">
          <AlertTitle>Tarif se nepodařilo načíst</AlertTitle>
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
      </>
    )
  }

  if (!plans.data) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>HobbyHub Plus</DialogTitle>
          <DialogDescription className="sr-only">Načítám, co obsahuje Plus.</DialogDescription>
        </DialogHeader>
        <div
          aria-busy
          aria-label="Načítám tarif Plus"
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-64 w-full" />
        </div>
      </>
    )
  }

  return (
    <PlusOfferStep
      plans={plans.data}
      intro={plusIntroSentence(context, plans.data)}
      product={step.product}
      onProductChange={(product) => onStepChange({ kind: "offer", product })}
      plusValidUntil={status.data?.plan === "plus" ? status.data.plusValidUntil : null}
      onBuy={() => onStepChange({ kind: "pay", product: step.product, back: step })}
      isPlansInNewTab={isPlansInNewTab}
    />
  )
}
