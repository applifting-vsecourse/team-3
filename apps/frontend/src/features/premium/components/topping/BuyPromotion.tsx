import { useQuery } from "@tanstack/react-query"

import { Button } from "@/components/ui/button"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import type { Product, PromotionState } from "@/features/premium/api/premiumSchemas"
import { formatPrice, TEST_PAYMENT, usedUpRefillSentence } from "@/features/premium/lib/premiumCopy"

/** None left: Plus with 1 a month, or one promotion, both paid for here (PO 7. 12.). */
export function BuyPromotion({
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
        <DialogTitle>{hasPlus ? "Promování ti došlo" : "Promovat akci"}</DialogTitle>
        <DialogDescription>
          {hasPlus
            ? `Promování z Plus máš tento měsíc použité.${usedUpRefillSentence(state.promotions.refillsAt, state.refillsIfExtendedAt, perMonth, plans.data)} Další můžeš dokoupit.`
            : `${why} Plus má ${perMonth} promování každý měsíc, jedno jde dokoupit i bez něj.`}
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
          Koupit 1 promování{prices ? ` · ${formatPrice(prices.promotion)}` : ""}
        </Button>
        <p className="text-sm text-muted-foreground">{TEST_PAYMENT}</p>
        <Button
          variant="link"
          className="h-10 self-start p-0 underline"
          onClick={onShowPlus}
        >
          Co obsahuje Plus
        </Button>
      </div>
    </>
  )
}
