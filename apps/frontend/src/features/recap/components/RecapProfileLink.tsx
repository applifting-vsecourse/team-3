import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import { recapPeriodsQueryOptions } from "@/features/recap/api/recapQueryOptions"

/** The way to the past months from Můj profil, once there is one. */
export function RecapProfileLink({ viewerId }: { viewerId: string }) {
  const periods = useQuery(recapPeriodsQueryOptions(viewerId))
  if (!periods.data?.months.length) return null
  return (
    <section
      aria-labelledby="recaps-heading"
      className="flex flex-col items-start gap-3"
    >
      <h2
        id="recaps-heading"
        className="type-card-heading"
      >
        Měsíc v kostce
      </h2>
      <p className="text-body">Kde to žilo, s kým a co bylo poprvé. Vidíš to jen ty.</p>
      <Button
        asChild
        variant="outline"
        size="lg"
      >
        <Link to={ROUTES.recaps}>Zobrazit měsíce</Link>
      </Button>
    </section>
  )
}
