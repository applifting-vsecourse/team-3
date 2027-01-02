import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"

import {
  plansQueryOptions,
  promotionStateQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { PurchaseStep } from "@/features/premium/components/payment/PurchaseSteps"
import { missingSentence, promotionWhoSentence } from "@/features/premium/lib/premiumCopy"

import { BuyPromotion } from "./BuyPromotion"
import { PromoteEventConfirm } from "./PromoteEventConfirm"
import { PromoteEventRefused } from "./PromoteEventRefused"

/**
 * „Promovat“ in the event's dialog (#104, US-15): the event recommended to the people it fits
 * (their interest, living near) for 3 days, and told to them once. With a promotion left
 * Potvrdit / Zrušit; without one the way to Plus or to one promotion, paid for right here in the
 * dialog (PO 7. 12.).
 */
export function PromoteEventBody({
  eventId,
  viewerId,
  missingToMin,
  onPromoted,
  onDone,
  onBuy,
}: {
  eventId: string
  viewerId: string
  missingToMin: number
  onPromoted?: () => void
  onDone: () => void
  /** None left: the purchase takes the dialog's place (PurchaseSteps in TopEventDialog). */
  onBuy: (step: PurchaseStep) => void
}) {
  const state = useQuery(promotionStateQueryOptions(eventId, viewerId))
  const plans = useQuery(plansQueryOptions())
  const radiusKm = plans.data?.promotionRadiusKm ?? 25
  const why = `${missingToMin > 0 ? `${missingSentence(missingToMin)} ` : ""}${promotionWhoSentence(radiusKm)}.`

  if (state.isPending) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Promovat akci</DialogTitle>
          <DialogDescription className="sr-only">
            Načítám, kolik promování ti zbývá.
          </DialogDescription>
        </DialogHeader>
        <div
          aria-busy
          aria-label="Načítám promování"
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-10 w-full" />
        </div>
      </>
    )
  }

  if (state.isError) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Promovat akci</DialogTitle>
          <DialogDescription className="sr-only">Promování se nepodařilo načíst.</DialogDescription>
        </DialogHeader>
        <Alert variant="destructive">
          <AlertTitle>Promování se nepodařilo načíst</AlertTitle>
          <AlertDescription>{state.error.message}</AlertDescription>
        </Alert>
        {/* the same way out as the topping's tab (QA-A129) */}
        <DialogFooter>
          <DialogClose asChild>
            <Button
              variant="outline"
              size="lg"
            >
              Zavřít
            </Button>
          </DialogClose>
          <Button
            size="lg"
            onClick={() => void state.refetch()}
          >
            <RefreshCw aria-hidden />
            Zkusit znovu
          </Button>
        </DialogFooter>
      </>
    )
  }

  const promotion = state.data
  if (promotion.refusal) return <PromoteEventRefused state={promotion} />
  if (promotion.promotions.total > 0 && promotion.endsAtIfPromotedNow) {
    return (
      <PromoteEventConfirm
        eventId={eventId}
        balance={promotion.promotions}
        plan={promotion.plan}
        endsAt={promotion.endsAtIfPromotedNow}
        why={why}
        onPromoted={onPromoted}
        onDone={onDone}
        onShowPlus={() => onBuy({ kind: "offer", product: "plus" })}
      />
    )
  }
  return (
    <BuyPromotion
      state={promotion}
      why={why}
      onBuy={(product) => onBuy({ kind: "pay", product, back: null })}
      onShowPlus={() => onBuy({ kind: "offer", product: "plus" })}
    />
  )
}
