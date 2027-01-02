import { useQuery } from "@tanstack/react-query"

import { apiErrorCode } from "@/lib/api-client"

import type { CheckoutOrigin, SettledPayment } from "@/features/premium/api/checkoutSchemas"
import {
  plansQueryOptions,
  promotionStateQueryOptions,
  toppingStateQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import {
  isPaidHeld,
  paidLine,
  paidPlusBenefit,
  paidSteps,
  paidTitle,
} from "@/features/premium/lib/checkout"
import { isPlusProduct } from "@/features/premium/lib/premiumCopy"

import { PaidBadge } from "./PaidBadge"
import { PaidNextAction } from "./PaidNextAction"
import { PaidSurface } from "./PaidSurface"

type PaidDoneProps = {
  settled: SettledPayment
  viewerName: string
  viewerId: string
  origin: CheckoutOrigin | undefined
}

/**
 * The payment went through. Plus: the crown over the payer's avatar, until when it holds and
 * one short sentence with the benefit the payer came for, its number from the plans; the main
 * button shows what Plus gives, the quiet one leads back. One topping or promotion: only the
 * tick, what the payer has now and what was paid. Opened again once Plus has run out or none
 * of that kind is left: only that it was paid and the way back — no crown, no confetti, no
 * next step.
 */
export function PaidDone({ settled, viewerName, viewerId, origin }: PaidDoneProps) {
  const { payment } = settled
  const { eventId, product } = payment
  const canCheckEvent = eventId !== null && !isPlusProduct(product)
  const promotion = useQuery({
    ...promotionStateQueryOptions(eventId ?? "", viewerId),
    enabled: canCheckEvent && product === "promotion",
    retry: false,
    refetchOnMount: "always",
  })
  const topping = useQuery({
    ...toppingStateQueryOptions(eventId ?? "", viewerId),
    enabled: canCheckEvent && product === "topping",
    retry: false,
    refetchOnMount: "always",
  })
  const current = product === "promotion" ? promotion : topping
  const hasCheckedEvent = canCheckEvent && current.isFetchedAfterMount
  const state = hasCheckedEvent && current.isSuccess ? current.data : undefined
  const code = hasCheckedEvent && current.isError ? apiErrorCode(current.error) : undefined
  const refusal = code === "NOT_ORGANIZER" || code === "EVENT_NOT_FOUND" ? code : state?.refusal
  // The event may already know a credit was spent after the receipt was issued.
  const premium =
    !state || !isPaidHeld(product, settled.premium)
      ? settled.premium
      : "promotions" in state
        ? { ...settled.premium, promotions: state.promotions }
        : { ...settled.premium, toppings: state.toppings }
  const isHeld = isPaidHeld(product, premium)
  const hasPlus = isPlusProduct(product) && isHeld
  const plans = useQuery({ ...plansQueryOptions(), enabled: hasPlus })
  const benefit = hasPlus ? paidPlusBenefit(origin, product, premium, plans.data) : null
  const steps = paidSteps({ origin, product, eventId, isHeld, refusal })

  return (
    <PaidSurface hasConfetti={isHeld}>
      <PaidBadge plusOf={hasPlus ? viewerName : undefined} />
      <div className="flex flex-col gap-3 text-body md:text-[17px] md:leading-normal">
        <h1 className="type-title text-balance max-xs:text-2xl">
          {paidTitle(payment.product, premium)}
        </h1>
        <p>
          {paidLine(payment.product, payment.amount, premium)}
          {benefit ? <span> {benefit}</span> : null}
        </p>
        {steps.note ? <p className="text-balance text-on-hero-muted">{steps.note}</p> : null}
      </div>
      <div className="flex w-full max-w-[360px] flex-col gap-1 xs:pt-1">
        <PaidNextAction action={steps.primary} />
        {steps.back ? (
          <PaidNextAction
            action={steps.back}
            isQuiet
          />
        ) : null}
      </div>
    </PaidSurface>
  )
}
