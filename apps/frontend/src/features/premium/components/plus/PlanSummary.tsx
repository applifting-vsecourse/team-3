import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import type { PremiumStatus } from "@/features/premium/api/premiumSchemas"
import {
  balanceRefillSentence,
  formatPlanDay,
  PRODUCT_SEARCH,
  promotionsLeftLabel,
  toppingsDetail,
  toppingsLeftLabel,
} from "@/features/premium/lib/premiumCopy"
import { membersOnlyLeftLabel } from "@/features/premium/lib/starterCopy"

export function PlanSummary({ status }: { status: PremiumStatus }) {
  const plans = useQuery(plansQueryOptions())
  const perMonth = plans.data?.plusToppingsPerMonth ?? 3
  const promotionsPerMonth = plans.data?.plusPromotionsPerMonth ?? 1
  const { toppings, promotions } = status
  const detail = toppingsDetail(toppings)
  const promotionsDetail = toppingsDetail(promotions)
  const isPlus = status.plan === "plus" && status.plusValidUntil !== null
  return (
    <>
      <p className="text-body font-semibold">
        {isPlus ? `Plus do ${formatPlanDay(status.plusValidUntil!)}` : "Free"}
      </p>
      <p className="text-body">
        {toppingsLeftLabel(toppings.total)}
        {detail ? ` (${detail})` : ""}.
        {toppings.refillsAt ? ` ${balanceRefillSentence("topování", toppings, perMonth)}` : ""}
        {isPlus && !toppings.refillsAt ? " Plus skončí dřív, než se topování doplní." : ""}
      </p>
      <p className="text-body">
        {promotionsLeftLabel(promotions.total)}
        {promotionsDetail ? ` (${promotionsDetail})` : ""}.
        {promotions.refillsAt
          ? ` ${balanceRefillSentence("promování", promotions, promotionsPerMonth)}`
          : ""}
        {isPlus && !promotions.refillsAt ? " Plus skončí dřív, než se promování doplní." : ""}
      </p>
      {/* with Plus they have no limit, so there is nothing to count */}
      {isPlus ? null : (
        <>
          <p className="text-body">{membersOnlyLeftLabel(status.starterMembersOnlyLeft)}</p>
          <p className="text-sm text-muted-foreground">
            S Plus máš {perMonth} topování a {promotionsPerMonth} promování každý měsíc, akce
            skupiny jen pro členy bez omezení a víc lidí denně v Najdi parťáka.
          </p>
        </>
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
