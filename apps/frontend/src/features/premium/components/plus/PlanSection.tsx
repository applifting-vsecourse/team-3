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
  balanceRefillSentence,
  formatPlanDay,
  PRODUCT_SEARCH,
  promotionsLeftLabel,
  refillIfExtendedSentence,
  toppingsDetail,
  toppingsLeftLabel,
} from "@/features/premium/lib/premiumCopy"
import { membersOnlyLeftLabel } from "@/features/premium/lib/starterCopy"

/**
 * „Tarif“ in Můj profil (#354, PO 29. 11.): the plan, how many toppings, promotions and
 * free members-only events are left, and when the plan's refill. A block separated by space, not
 * a card (DESIGN.md › Layout), like „Najdi parťáka“.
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
      </p>
      <p className="text-body">
        {promotionsLeftLabel(promotions.total)}
        {promotionsDetail ? ` (${promotionsDetail})` : ""}.
        {promotions.refillsAt
          ? ` ${balanceRefillSentence("promování", promotions, promotionsPerMonth)}`
          : ""}
      </p>
      {status.refillsIfExtendedAt ? (
        <p className="text-body">
          {refillIfExtendedSentence(status.refillsIfExtendedAt, {
            plusToppingsPerMonth: perMonth,
            plusPromotionsPerMonth: promotionsPerMonth,
          })}
        </p>
      ) : null}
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
