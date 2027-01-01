import { useId } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { LogoMark } from "@/components/Logo/Logo"
import { Button } from "@/components/ui/button"

import { recapPeriodsQueryOptions } from "@/features/recap/api/recapQueryOptions"
import { recapTitle } from "@/features/recap/lib/recapCopy"

/**
 * The last month in a nutshell on Moje: it changes with the next month, so it is there until this
 * one ends. An extra: while loading, on an error and before the first month ends, nothing.
 */
export function RecapBanner({ viewerId }: { viewerId: string }) {
  const titleId = useId()
  const periods = useQuery(recapPeriodsQueryOptions(viewerId))
  const latest = periods.data?.months[0]
  if (!latest) return null
  const year = latest.slice(0, 4)
  const shouldShowYear = latest.endsWith("-12") && periods.data?.years.includes(year)
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl on-hero p-4 text-on-hero md:p-5"
    >
      <LogoMark
        isOnHero
        className="size-10 shrink-0"
      />
      <div className="flex min-w-48 flex-1 flex-col gap-1">
        <h2
          id={titleId}
          className="type-card-title"
        >
          {recapTitle(latest)}
        </h2>
        <p className="text-sm text-on-hero-muted">Kde to žilo, s kým a kam vyrazit dál.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          asChild
          size="lg"
          className="h-11"
        >
          <Link
            to={ROUTES.recap}
            params={{ period: latest }}
          >
            {shouldShowYear ? "Otevřít prosinec" : "Otevřít"}
          </Link>
        </Button>
        {shouldShowYear && (
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-11"
          >
            <Link
              to={ROUTES.recap}
              params={{ period: year }}
            >
              Rok {year} v kostce
            </Link>
          </Button>
        )}
        <Button
          asChild
          size="lg"
          variant="ghost"
          className="h-11"
        >
          <Link to={ROUTES.recaps}>Měsíce a roky</Link>
        </Button>
      </div>
    </section>
  )
}
