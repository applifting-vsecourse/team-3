import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import { premiumStatusQueryOptions } from "@/features/premium/api/premiumQueryOptions"

import { PlanSummary } from "./PlanSummary"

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
