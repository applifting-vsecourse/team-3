import { useQuery } from "@tanstack/react-query"

import { Button } from "@/components/ui/button"
import {
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import type { Product, ToppingState } from "@/features/premium/api/premiumSchemas"
import {
  formatPrice,
  refillSentence,
  TOPPING_WHERE,
  toppingDaysLabel,
} from "@/features/premium/lib/premiumCopy"

/**
 * No topping left (PO 29. 11.): Plus with 3 a month, or one topping. Both are paid for right
 * here in the dialog (PO 7. 12.), „Co obsahuje Plus“ opens the offer in it too. Plus already
 * running offers only the single one and says when the month's 3 come back.
 */
export function BuyTopping({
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
