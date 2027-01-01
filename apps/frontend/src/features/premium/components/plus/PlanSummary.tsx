import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import type { PremiumStatus } from "@/features/premium/api/premiumSchemas"
import {
  formatPlanDay,
  PRODUCT_SEARCH,
  promotionsLeftLabel,
  refillSentence,
  toppingsDetail,
  toppingsLeftLabel,
} from "@/features/premium/lib/premiumCopy"

export function PlanSummary({ status }: { status: PremiumStatus }) {
  const plans = useQuery(plansQueryOptions())
  const perMonth = plans.data?.plusToppingsPerMonth ?? 3
  const promotionsPerMonth = plans.data?.plusPromotionsPerMonth ?? 1
  const { toppings } = status
  const detail = toppingsDetail(toppings)
  const isPlus = status.plan === "plus" && status.plusValidUntil !== null
  return (
    <>
      <p className="text-body font-semibold">
        {isPlus ? `Plus do ${formatPlanDay(status.plusValidUntil!)}` : "Free"}
      </p>
      <p className="text-body">
        {toppingsLeftLabel(toppings.total)}
        {detail ? ` (${detail})` : ""}.
        {toppings.refillsAt ? ` ${refillSentence(toppings.refillsAt, perMonth)}` : ""}
        {isPlus && !toppings.refillsAt ? " Plus skončí dřív, než se topování doplní." : ""}
      </p>
      {/* promotions (#104): with Plus even at 0, with when they refill; on Free only some */}
      {isPlus || status.promotions.total > 0 ? (
        <p className="text-body">
          {promotionsLeftLabel(status.promotions.total)}.
          {status.promotions.refillsAt
            ? ` ${refillSentence(status.promotions.refillsAt, promotionsPerMonth)}`
            : ""}
          {isPlus && !status.promotions.refillsAt
            ? " Plus skončí dřív, než se promování doplní."
            : ""}
        </p>
      ) : null}
      {isPlus ? null : (
        <p className="text-sm text-muted-foreground">
          S Plus máš {perMonth} topování akcí a promování každý měsíc, akce skupiny jen pro členy a
          víc lidí denně v Najdi parťáka.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {isPlus ? (
          <Button
            asChild
            variant="outline"
            size="lg"
          >
            <Link
              to={ROUTES.payment}
              search={{ produkt: PRODUCT_SEARCH.plus, odkud: "profile" }}
            >
              Prodloužit Plus
            </Link>
          </Button>
        ) : null}
        <Button
          asChild
          variant="outline"
          size="lg"
        >
          <Link to={ROUTES.plans}>Zobrazit tarify</Link>
        </Button>
      </div>
    </>
  )
}
