import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { recapPeriodsQueryOptions } from "@/features/recap/api/recapQueryOptions"
import { RecapPeriodList } from "@/features/recap/components/RecapPeriodList"

/** /mesic-v-kostce: every recap I can open. An open one lies over it, closing comes back here. */
export function RecapsPage({ viewerId, story }: { viewerId: string; story?: ReactNode }) {
  const periods = useQuery(recapPeriodsQueryOptions(viewerId))
  return (
    <>
      <Seo title="Měsíc v kostce" />
      <PageBand
        title="Měsíc v kostce"
        description="Každý měsíc jeden příběh. Vidíš ho jen ty."
        back={{ to: ROUTES.myEvents, fallbackLabel: "Moje akce" }}
      />
      <div className={cn(PAGE_WITH_NAV, "gap-8")}>
        {periods.isPending ? (
          <div
            aria-busy
            aria-label="Načítám měsíce"
            className="flex max-w-2xl flex-col gap-3"
          >
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : periods.isError ? (
          <div
            role="alert"
            className="flex flex-col items-start gap-3"
          >
            <p>Měsíce se nepodařilo načíst.</p>
            <Button
              variant="outline"
              size="lg"
              onClick={() => void periods.refetch()}
            >
              Zkusit znovu
            </Button>
          </div>
        ) : periods.data.months.length === 0 ? (
          <p className="max-w-2xl">
            Tvůj první měsíc v kostce tu bude, až tenhle měsíc skončí. Do té doby na nějaké akce
            vyraz, ať je o čem vyprávět.
          </p>
        ) : (
          <>
            {periods.data.years.length > 0 ? (
              <RecapPeriodList
                periods={periods.data.years}
                note="V tarifu Plus"
              />
            ) : null}
            <RecapPeriodList periods={periods.data.months} />
          </>
        )}
      </div>
      {story}
    </>
  )
}
