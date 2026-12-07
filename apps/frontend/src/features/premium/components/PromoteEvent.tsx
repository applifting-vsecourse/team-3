import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Loader2, RefreshCw } from "lucide-react"
import { toast } from "sonner"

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
import { apiErrorCode } from "@/lib/api-client"

import {
  plansQueryOptions,
  promotionStateQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { Product, PromotionState } from "@/features/premium/api/premiumSchemas"
import { usePromoteEvent } from "@/features/premium/hooks/usePremiumMutations"
import {
  formatPrice,
  formatToppingEnd,
  promotionQuestion,
  promotionUntilSentence,
  promotionWhoSentence,
  refillSentence,
} from "@/features/premium/lib/premiumCopy"

import { PurchaseSteps, type PurchaseStep } from "./PurchaseSteps"

/** „Akci chybí 2 lidé.“ — why promoting is the way for this event (US-15). */
export const missingSentence = (missing: number): string =>
  `Akci chybí ${missing} ${missing === 1 ? "člověk" : missing <= 4 ? "lidé" : "lidí"}.`

/**
 * „Propagovat“ in the event's dialog (#104, US-15): the event recommended to the people it fits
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
}: {
  eventId: string
  viewerId: string
  missingToMin: number
  onPromoted?: () => void
  onDone: () => void
}) {
  const state = useQuery(promotionStateQueryOptions(eventId, viewerId))
  const plans = useQuery(plansQueryOptions())
  const radiusKm = plans.data?.promotionRadiusKm ?? 25
  const why = `${missingToMin > 0 ? `${missingSentence(missingToMin)} ` : ""}${promotionWhoSentence(radiusKm)}.`
  // buying inside the dialog (PO 7. 12.); after paying the state behind says what is true now
  const [purchase, setPurchase] = useState<PurchaseStep | null>(null)

  if (purchase) {
    return (
      <PurchaseSteps
        viewerId={viewerId}
        step={purchase}
        onStepChange={setPurchase}
        context="promotion"
        eventId={eventId}
        continueLabel="Propagovat akci"
        onContinue={() => setPurchase(null)}
      />
    )
  }

  if (state.isPending) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Propagovat akci</DialogTitle>
          <DialogDescription className="sr-only">
            Načítám, kolik propagací ti zbývá.
          </DialogDescription>
        </DialogHeader>
        <div
          aria-busy
          aria-label="Načítám propagaci"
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
          <DialogTitle>Propagovat akci</DialogTitle>
          <DialogDescription className="sr-only">Propagaci se nepodařilo načíst.</DialogDescription>
        </DialogHeader>
        <Alert variant="destructive">
          <AlertTitle>Propagaci se nepodařilo načíst</AlertTitle>
          <AlertDescription>{state.error.message}</AlertDescription>
        </Alert>
        <DialogFooter>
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
  if (promotion.refusal) return <Refused state={promotion} />
  if (promotion.promotions.total > 0 && promotion.endsAtIfPromotedNow) {
    return (
      <Confirm
        eventId={eventId}
        total={promotion.promotions.total}
        endsAt={promotion.endsAtIfPromotedNow}
        why={why}
        onPromoted={onPromoted}
        onDone={onDone}
      />
    )
  }
  return (
    <BuyPromotion
      state={promotion}
      why={why}
      onBuy={(product) => setPurchase({ kind: "pay", product, back: null })}
      onShowPlus={() => setPurchase({ kind: "offer", product: "plus" })}
    />
  )
}

function Refused({ state }: { state: PromotionState }) {
  const { title, text } =
    state.refusal === "ALREADY_RECOMMENDED" && state.recommendedUntil
      ? {
          title: "Akce je propagovaná",
          text: `Lidé se stejným zájmem v okolí ji vidí se štítkem „Propagováno“ do ${formatToppingEnd(state.recommendedUntil)}.`,
        }
      : state.refusal === "EVENT_STARTED"
        ? { title: "Propagovat už nejde", text: "Akce už začala." }
        : state.refusal === "EVENT_NOT_PUBLIC"
          ? { title: "Propagovat nejde", text: "Propagovat jde jen veřejnou akci." }
          : state.refusal === "EVENT_FULL"
            ? { title: "Propagovat nejde", text: "Akce je plná, další místo na ní není." }
            : { title: "Propagovat nejde", text: "Zrušenou akci propagovat nejde." }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{text}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose asChild>
          <Button size="lg">Zavřít</Button>
        </DialogClose>
      </DialogFooter>
    </>
  )
}

function Confirm({
  eventId,
  total,
  endsAt,
  why,
  onPromoted,
  onDone,
}: {
  eventId: string
  total: number
  endsAt: Date
  why: string
  onPromoted?: () => void
  onDone: () => void
}) {
  const promote = usePromoteEvent(eventId, onPromoted)
  // NO_PROMOTIONS refreshes the state behind (onSettled): the dialog then shows what is true
  const error =
    promote.error && apiErrorCode(promote.error) !== "NO_PROMOTIONS" ? promote.error : null
  return (
    <>
      <DialogHeader>
        <DialogTitle>{promotionQuestion(total)}</DialogTitle>
        <DialogDescription>
          {why} {promotionUntilSentence(endsAt)}
        </DialogDescription>
      </DialogHeader>
      {error ? (
        <Alert
          variant="destructive"
          role="alert"
        >
          <AlertTitle>Propagovat se nepovedlo</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      ) : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button
            variant="outline"
            size="lg"
          >
            Zrušit
          </Button>
        </DialogClose>
        <Button
          size="lg"
          disabled={promote.isPending}
          onClick={() =>
            promote.mutate(undefined, {
              onSuccess: (promoted) => {
                toast.success(
                  `Akce je propagovaná do ${formatToppingEnd(promoted.recommendedUntil)}.`,
                )
                onDone()
              },
            })
          }
        >
          {promote.isPending ? (
            <Loader2
              aria-hidden
              className="size-4 animate-spin"
            />
          ) : null}
          Propagovat
        </Button>
      </DialogFooter>
    </>
  )
}

/** None left: Plus with 1 a month, or one promotion, both paid for here (PO 7. 12.). */
function BuyPromotion({
  state,
  why,
  onBuy,
  onShowPlus,
}: {
  state: PromotionState
  why: string
  onBuy: (product: Product) => void
  onShowPlus: () => void
}) {
  const plans = useQuery(plansQueryOptions())
  const prices = plans.data?.prices
  const perMonth = plans.data?.plusPromotionsPerMonth ?? 1
  const hasPlus = state.plan === "plus"
  return (
    <>
      <DialogHeader>
        <DialogTitle>{hasPlus ? "Propagace ti došla" : "Propagovat akci"}</DialogTitle>
        <DialogDescription>
          {hasPlus
            ? `Propagaci z Plus máš tento měsíc použitou.${state.promotions.refillsAt ? ` ${refillSentence(state.promotions.refillsAt, perMonth)}` : ""} Další můžeš dokoupit.`
            : `${why} Plus má ${perMonth} propagaci každý měsíc, jedna jde dokoupit i bez něj.`}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        {hasPlus ? null : (
          <Button
            size="lg"
            onClick={() => onBuy("plus")}
          >
            Pořídit Plus{prices ? ` · ${formatPrice(prices.plus)} měsíčně` : ""}
          </Button>
        )}
        <Button
          variant={hasPlus ? "default" : "outline"}
          size="lg"
          onClick={() => onBuy("promotion")}
        >
          Koupit 1 propagaci{prices ? ` · ${formatPrice(prices.promotion)}` : ""}
        </Button>
        <p className="text-sm text-muted-foreground">
          Platba je jen simulovaná, nic se neplatí.{" "}
          <Button
            variant="link"
            className="h-auto p-0 font-medium"
            onClick={onShowPlus}
          >
            Co obsahuje Plus
          </Button>
        </p>
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button
            variant="ghost"
            size="lg"
          >
            Zrušit
          </Button>
        </DialogClose>
      </DialogFooter>
    </>
  )
}
