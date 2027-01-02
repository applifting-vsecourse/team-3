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

import { toppingStateQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import { type PurchaseStep } from "@/features/premium/components/payment/PurchaseSteps"

import { BuyTopping } from "./BuyTopping"
import { TopEventConfirm } from "./TopEventConfirm"
import { TopEventRefused } from "./TopEventRefused"

export function TopEventBody({
  eventId,
  viewerId,
  onTopped,
  onDone,
  onBuy,
}: {
  eventId: string
  viewerId: string
  onTopped?: () => void
  onDone: () => void
  /** None left: the purchase takes the dialog's place (PurchaseSteps). */
  onBuy: (step: PurchaseStep) => void
}) {
  const state = useQuery(toppingStateQueryOptions(eventId, viewerId))

  if (state.isPending) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Topovat akci</DialogTitle>
          <DialogDescription className="sr-only">
            Načítám, kolik topování ti zbývá.
          </DialogDescription>
        </DialogHeader>
        <div
          aria-busy
          aria-label="Načítám topování"
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-10 w-full" />
        </div>
      </>
    )
  }

  if (state.isError) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Topovat akci</DialogTitle>
          <DialogDescription className="sr-only">Topování se nepodařilo načíst.</DialogDescription>
        </DialogHeader>
        <Alert variant="destructive">
          <AlertTitle>Topování se nepodařilo načíst</AlertTitle>
          <AlertDescription>{state.error.message}</AlertDescription>
        </Alert>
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

  const topping = state.data
  if (topping.refusal) return <TopEventRefused state={topping} />
  if (topping.toppings.total > 0 && topping.endsAtIfToppedNow) {
    return (
      <TopEventConfirm
        eventId={eventId}
        balance={topping.toppings}
        plan={topping.plan}
        endsAt={topping.endsAtIfToppedNow}
        onTopped={onTopped}
        onDone={onDone}
        onShowPlus={() => onBuy({ kind: "offer", product: "plus" })}
      />
    )
  }
  return (
    <BuyTopping
      state={topping}
      onBuy={(product) => onBuy({ kind: "pay", product, back: null })}
      onShowPlus={() => onBuy({ kind: "offer", product: "plus" })}
    />
  )
}
