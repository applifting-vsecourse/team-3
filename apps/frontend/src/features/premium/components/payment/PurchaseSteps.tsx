import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"

import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { PremiumStatus, Product } from "@/features/premium/api/premiumSchemas"
import { PlusOfferStep } from "@/features/premium/components/plus/PlusOfferStep"
import { useCheckoutVisible } from "@/features/premium/hooks/useCheckout"
import { originOf } from "@/features/premium/lib/checkout"
import {
  isPlusProduct,
  plusIntroSentence,
  type PlusDialogContext,
  type PlusProduct,
} from "@/features/premium/lib/premiumCopy"

import { PaidStep } from "./PaidStep"
import { PaymentStep } from "./PaymentStep"
import { PlanLoadError } from "./PlanLoadError"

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
  onBuyInNewTab?: () => void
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
  onBuyInNewTab,
  continueLabel,
  onContinue,
  isPlansInNewTab = context === "membersOnly",
}: PurchaseStepsProps) {
  const navigate = useNavigate()
  const isOnScreen = useCheckoutVisible()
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
        origin={originOf(context, eventId)}
        onBack={() => onStepChange(step.back)}
        onPaid={({ paymentId, premium }) => {
          // what the page refreshes after a payment happens as before
          onPaid?.()
          if (!isOnScreen.current) {
            // the dialog was closed while paying: its owner hears „paid“ as it always did and
            // nobody is taken anywhere
            onStepChange({ kind: "paid", product: step.product, premium })
            return
          }
          // the simulation ends where Stripe does: on „Zaplaceno“, with the payment the
          // server can check and where it was started
          void navigate({
            to: ROUTES.paid,
            search: { platba: paymentId, odkud: originOf(context, eventId) },
          })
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
      <PlanLoadError
        message={plans.error.message}
        onRetry={() => void plans.refetch()}
      />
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
      onBuy={() => {
        if (isPlansInNewTab) return onBuyInNewTab?.()
        onStepChange({ kind: "pay", product: step.product, back: step })
      }}
      // the event's form under the dialog has no „leave?“ guard: /tarify opens beside it (review #727)
      isPlansInNewTab={isPlansInNewTab}
      // paying leaves the page too, so there it opens beside the form as well
      isPayInNewTab={isPlansInNewTab}
    />
  )
}
