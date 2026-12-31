import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapShareRing } from "@/features/recap/components/RecapShareRing"

/** Where I went most: the municipality, never an address, and how far it all was. */
export function PlaceCard({ recap }: { recap: Recap }) {
  const { topPlace: place, travelledKm, numbers } = recap
  if (!place) return null
  return (
    <RecapCard
      visual={
        <RecapShareRing
          count={place.count}
          total={numbers.events}
        />
      }
      kicker="Tady to žilo"
      title={place.name}
      line={
        travelledKm !== null && travelledKm > 0
          ? `Za všemi akcemi to dohromady bylo ${travelledKm} km vzdušnou čarou.`
          : null
      }
      actions={
        <Button
          asChild
          size="lg"
          className="h-12 text-base"
        >
          <Link
            to={ROUTES.events}
            search={{ lokalita: place.slug, okoli: "10" }}
          >
            Akce do 10 km
          </Link>
        </Button>
      }
    />
  )
}
