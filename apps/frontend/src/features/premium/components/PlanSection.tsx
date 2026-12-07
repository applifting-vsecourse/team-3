import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { RefreshCw } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { PremiumStatus } from "@/features/premium/api/premiumSchemas"
import {
  formatPlanDay,
  PRODUCT_SEARCH,
  promotionsLeftLabel,
  refillSentence,
  toppingsDetail,
  toppingsLeftLabel,
} from "@/features/premium/lib/premiumCopy"

/**
 * „Tarif“ in Můj profil (#354, PO 29. 11.): the plan, how many toppings are left and when they
 * refill. A block separated by space, not a card (DESIGN.md › Layout), like „Najdi parťáka“.
 */
export function PlanSection({ viewerId }: { viewerId: string }) {
  const status = useQuery(premiumStatusQueryOptions(viewerId))
  return (
    <section
      aria-labelledby="plan-heading"
      className="flex flex-col items-start gap-3"
    >
      <h2
        id="plan-heading"
        className="type-card-heading"
      >
        Tarif
      </h2>
      {status.isPending ? (
        <div
          aria-busy
          aria-label="Načítám tarif"
          className="flex w-full max-w-md flex-col gap-2"
        >
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-5 w-2/3" />
        </div>
      ) : status.isError ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">Tarif se nepodařilo načíst.</p>
          <Button
            variant="outline"
            size="lg"
            onClick={() => void status.refetch()}
          >
            <RefreshCw aria-hidden />
            Zkusit znovu
          </Button>
        </div>
      ) : (
        <PlanSummary status={status.data} />
      )}
    </section>
  )
}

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
          S Plus máš {perMonth} topování akcí a propagaci každý měsíc, akce skupiny jen pro členy a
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
              search={{ produkt: PRODUCT_SEARCH.plus }}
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
