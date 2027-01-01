import { useState } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Plans } from "@/features/premium/api/premiumSchemas"
import { PlusPeriodToggle } from "@/features/premium/components/plus/PlusPeriodToggle"
import {
  formatPlanDay,
  formatPrice,
  plusYearSavingLabel,
  PRODUCT_SEARCH,
  TEST_PAYMENT,
  type PlusProduct,
} from "@/features/premium/lib/premiumCopy"

export function PlanPurchase({
  prices,
  plusUntil,
}: {
  prices: Plans["prices"]
  plusUntil: Date | null
}) {
  const [plusProduct, setPlusProduct] = useState<PlusProduct>("plus")
  return (
    <div className="flex flex-col items-start gap-3">
      {plusUntil ? <p className="text-body">Plus máš do {formatPlanDay(plusUntil)}.</p> : null}
      <PlusPeriodToggle
        value={plusProduct}
        onChange={setPlusProduct}
        saving={plusYearSavingLabel(prices)}
        yearPrice={formatPrice(prices.plus_year)}
      />
      <div className="flex flex-wrap gap-3">
        <Button
          asChild
          size="lg"
        >
          <Link
            to={ROUTES.payment}
            search={{ produkt: PRODUCT_SEARCH[plusProduct] }}
          >
            {plusUntil
              ? `Prodloužit Plus o ${plusProduct === "plus_year" ? "rok" : "měsíc"}`
              : plusProduct === "plus_year"
                ? `Pořídit Plus na rok za ${formatPrice(prices.plus_year)}`
                : `Pořídit Plus za ${formatPrice(prices.plus)}`}
          </Link>
        </Button>
        <Button
          asChild
          variant="outline"
          size="lg"
        >
          <Link
            to={ROUTES.payment}
            search={{ produkt: PRODUCT_SEARCH.topping }}
          >
            Koupit 1 topování za {formatPrice(prices.topping)}
          </Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {TEST_PAYMENT} Topování i promování použiješ v detailu své akce.
      </p>
    </div>
  )
}
