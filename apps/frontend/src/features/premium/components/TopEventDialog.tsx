import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Loader2, RefreshCw, TrendingUp } from "lucide-react"
import { toast } from "sonner"

import { PlusOffer } from "@/components/PlusOffer/PlusOffer"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { apiErrorCode } from "@/lib/api-client"
import { peopleLabel } from "@/lib/occupancy"

import {
  plansQueryOptions,
  toppingStateQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { Product, ToppingState } from "@/features/premium/api/premiumSchemas"
import { useTopEvent } from "@/features/premium/hooks/usePremiumMutations"
import {
  formatPrice,
  formatToppingEnd,
  promotionWhoSentence,
  refillSentence,
  TOPPING_WHERE,
  toppingDaysLabel,
  toppingQuestion,
  toppingUntilSentence,
} from "@/features/premium/lib/premiumCopy"

import { PURCHASE_DIALOG_CLASS } from "./PlusDialog"
import { PromoteEventBody } from "./PromoteEvent"
import { PurchaseSteps, type PurchaseStep } from "./PurchaseSteps"

/** The dialog's two services (#69, #104): on top of the list, or shown to the people it fits. */
export type VisibilityTab = "topping" | "promotion"

type TopEventDialogProps = {
  eventId: string
  viewerId: string
  /** Topped already: the button says so and the dialog says until when. */
  isPromoted: boolean
  /** Open: by the button, or by the link `?topovat=1` (the organizer's e-mail, #405). */
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** After a topping or a promotion, done or refused: the page refreshes the event and the lists. */
  onTopped?: () => void
  /**
   * People missing to the minimum (#104, US-15 „akce, které chybí lidé“): the dialog opens on
   * the promotion then, it brings the people who fit.
   */
  missingToMin?: number
  /** The tab asked for by the link (the e-mail's `?propagovat=1`, #104). */
  initialTab?: VisibilityTab
}

/**
 * „Zviditelnit akci“ (#69, #104, PO 29. 11.): only on the event's detail, only for its organizer
 * (the page decides). One button, one dialog with two tabs, so promoting never becomes a second
 * big call to action: „Propagovat“ (shown to the people with the same interest near, #104) and
 * „Topovat“ (on top of the list, #69). An event missing people opens on „Propagovat“. Topping: with a topping left „Použít 1 ze 3 topování? Akce
 * bude nahoře do …“ and Potvrdit / Zrušit; without one the way to Plus or to one topping, paid
 * for right here (PurchaseSteps, PO 7. 12.): while buying the tabs step aside, so switching
 * them can't drop a payment, and after it the tab it started from comes back. The kit's Dialog
 * keeps the focus inside and gives it back to the button.
 */
export function TopEventDialog({
  eventId,
  viewerId,
  isPromoted,
  isOpen,
  onOpenChange,
  onTopped,
  missingToMin = 0,
  initialTab,
}: TopEventDialogProps) {
  const defaultTab: VisibilityTab = initialTab ?? (missingToMin > 0 ? "promotion" : "topping")
  // N26: people missing and nothing bought yet — the button is an offer card in the panel, with
  // what the promotion (the dialog's first tab then) does
  const isOffer = missingToMin > 0 && !isPromoted
  const plans = useQuery({ ...plansQueryOptions(), enabled: isOffer })
  const trigger = (
    <DialogTrigger asChild>
      <Button
        variant={isOffer ? "default" : "outline"}
        size="lg"
        className={isOffer ? "h-11" : "self-start"}
      >
        <TrendingUp aria-hidden />
        {isPromoted ? "Zviditelnit akci · Topováno" : "Zviditelnit akci"}
      </Button>
    </DialogTrigger>
  )
  const tabs: { value: VisibilityTab; label: string }[] =
    defaultTab === "promotion"
      ? [
          { value: "promotion", label: "Propagovat" },
          { value: "topping", label: "Topovat" },
        ]
      : [
          { value: "topping", label: "Topovat" },
          { value: "promotion", label: "Propagovat" },
        ]
  return (
    <Dialog
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      {isOffer ? (
        <PlusOffer
          icon={TrendingUp}
          title={`Chybí ${peopleLabel(missingToMin)} do minima`}
          actions={trigger}
        >
          {plans.data ? `${promotionWhoSentence(plans.data.promotionRadiusKm)}.` : null}
        </PlusOffer>
      ) : (
        trigger
      )}
      <DialogContent className={PURCHASE_DIALOG_CLASS}>
        {isOpen ? (
          <VisibilityTabs
            eventId={eventId}
            viewerId={viewerId}
            defaultTab={defaultTab}
            tabs={tabs}
            missingToMin={missingToMin}
            onTopped={onTopped}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

/**
 * The dialog's inside, mounted while it is open (each opening starts on `defaultTab`): the two
 * tabs, or a purchase started in one of them in their place.
 */
function VisibilityTabs({
  eventId,
  viewerId,
  defaultTab,
  tabs,
  missingToMin,
  onTopped,
  onDone,
}: {
  eventId: string
  viewerId: string
  defaultTab: VisibilityTab
  tabs: { value: VisibilityTab; label: string }[]
  missingToMin: number
  onTopped?: () => void
  onDone: () => void
}) {
  const [tab, setTab] = useState<VisibilityTab>(defaultTab)
  // buying inside the dialog (PO 7. 12.); after paying the tab behind says what is true now
  const [purchase, setPurchase] = useState<PurchaseStep | null>(null)
  const buy = (step: PurchaseStep) => setPurchase(step)

  if (purchase) {
    return (
      <PurchaseSteps
        viewerId={viewerId}
        step={purchase}
        onStepChange={setPurchase}
        context={tab}
        eventId={eventId}
        continueLabel={tab === "promotion" ? "Propagovat akci" : "Topovat akci"}
        onContinue={() => setPurchase(null)}
      />
    )
  }

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as VisibilityTab)}
      className="gap-4"
    >
      <TabsList className="w-full">
        {tabs.map(({ value, label }) => (
          <TabsTrigger
            key={value}
            value={value}
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent
        value="topping"
        className="flex flex-col gap-4"
      >
        <TopEventBody
          eventId={eventId}
          viewerId={viewerId}
          onTopped={onTopped}
          onDone={onDone}
          onBuy={buy}
        />
      </TabsContent>
      <TabsContent
        value="promotion"
        className="flex flex-col gap-4"
      >
        <PromoteEventBody
          eventId={eventId}
          viewerId={viewerId}
          missingToMin={missingToMin}
          onPromoted={onTopped}
          onDone={onDone}
          onBuy={buy}
        />
      </TabsContent>
    </Tabs>
  )
}

function TopEventBody({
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
  if (topping.refusal) return <Refused state={topping} />
  if (topping.toppings.total > 0 && topping.endsAtIfToppedNow) {
    return (
      <Confirm
        eventId={eventId}
        total={topping.toppings.total}
        endsAt={topping.endsAtIfToppedNow}
        onTopped={onTopped}
        onDone={onDone}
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

/** Topped already, started, not public or cancelled: why not, and the way out. */
function Refused({ state }: { state: ToppingState }) {
  const { title, text } =
    state.refusal === "ALREADY_PROMOTED" && state.promotedUntil
      ? {
          title: "Akce je topovaná",
          text: `Je nahoře v seznamech do ${formatToppingEnd(state.promotedUntil)}. Pak ji můžeš topovat znovu.`,
        }
      : state.refusal === "EVENT_STARTED"
        ? { title: "Topovat už nejde", text: "Akce už začala." }
        : state.refusal === "EVENT_NOT_PUBLIC"
          ? {
              title: "Topovat nejde",
              text: "Topovat jde jen veřejnou akci, jiné se v seznamech neukazují.",
            }
          : { title: "Topovat nejde", text: "Zrušenou akci topovat nejde." }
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

/** „Použít 1 ze 3 topování? Akce bude nahoře do …“ — Potvrdit / Zrušit. */
function Confirm({
  eventId,
  total,
  endsAt,
  onTopped,
  onDone,
}: {
  eventId: string
  total: number
  endsAt: Date
  onTopped?: () => void
  onDone: () => void
}) {
  const top = useTopEvent(eventId, onTopped)
  // NO_TOPPINGS etc. refresh the state behind (onSettled): the dialog then shows what is true
  const error = top.error && apiErrorCode(top.error) !== "NO_TOPPINGS" ? top.error : null
  return (
    <>
      <DialogHeader>
        <DialogTitle>{toppingQuestion(total)}</DialogTitle>
        <DialogDescription>
          {toppingUntilSentence(endsAt)} Do té doby bude první {TOPPING_WHERE}, se štítkem
          „Topováno“.
        </DialogDescription>
      </DialogHeader>
      {error ? (
        <Alert
          variant="destructive"
          role="alert"
        >
          <AlertTitle>Topovat se nepovedlo</AlertTitle>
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
          disabled={top.isPending}
          onClick={() =>
            top.mutate(undefined, {
              onSuccess: (topped) => {
                toast.success(`Akce je topovaná do ${formatToppingEnd(topped.promotedUntil)}.`)
                onDone()
              },
            })
          }
        >
          {top.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          Potvrdit
        </Button>
      </DialogFooter>
    </>
  )
}

/**
 * No topping left (PO 29. 11.): Plus with 3 a month, or one topping. Both are paid for right
 * here in the dialog (PO 7. 12.), „Co obsahuje Plus“ opens the offer in it too. Plus already
 * running offers only the single one and says when the month's 3 come back.
 */
function BuyTopping({
  state,
  onBuy,
  onShowPlus,
}: {
  state: ToppingState
  onBuy: (product: Product) => void
  onShowPlus: () => void
}) {
  const plans = useQuery(plansQueryOptions())
  const prices = plans.data?.prices
  const perMonth = plans.data?.plusToppingsPerMonth ?? 3
  const hasPlus = state.plan === "plus"
  return (
    <>
      <DialogHeader>
        <DialogTitle>{hasPlus ? "Topování ti došlo" : "Topovat akci"}</DialogTitle>
        <DialogDescription>
          {hasPlus
            ? `Tento měsíc máš všechna topování z Plus použitá.${state.toppings.refillsAt ? ` ${refillSentence(state.toppings.refillsAt, perMonth)}` : ""} Další můžeš dokoupit.`
            : `Topovaná akce je ${plans.data ? `${toppingDaysLabel(plans.data.toppingDays)} ` : ""}první ${TOPPING_WHERE}, se štítkem „Topováno“. Plus má ${perMonth} topování každý měsíc, jedno jde dokoupit i bez něj.`}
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
          onClick={() => onBuy("topping")}
        >
          Koupit 1 topování{prices ? ` · ${formatPrice(prices.topping)}` : ""}
        </Button>
        <p className="text-sm text-muted-foreground">
          Platba je jen simulovaná, nic se neplatí.{" "}
          <Button
            variant="link"
            className="h-auto p-0 font-medium text-foreground underline underline-offset-4"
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
