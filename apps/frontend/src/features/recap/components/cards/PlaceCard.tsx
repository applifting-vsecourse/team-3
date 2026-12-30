import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCircles } from "@/features/recap/components/RecapCircles"
import { RecapStat } from "@/features/recap/components/RecapStat"
import { counted, EVENTS } from "@/features/recap/lib/recapCopy"

/** Where I went most: the municipality, never an address, and how far it all was. */
export function PlaceCard({
  place,
  travelledKm,
}: {
  place: NonNullable<Recap["topPlace"]>
  travelledKm: number | null
}) {
  const hasDistance = travelledKm !== null && travelledKm > 0
  return (
    <RecapCard
      visual={
        <RecapCircles
          dots={[]}
          ring={
            hasDistance ? (
              <RecapStat
                value={travelledKm}
                unit="km"
              />
            ) : undefined
          }
        />
      }
      title={place.name}
      line={`Tady to žilo: ${counted(place.count, EVENTS)}.${
        hasDistance ? ` Za akcemi to dohromady bylo ${travelledKm} km vzdušnou čarou.` : ""
      }`}
      actions={
        <Button
          asChild
          size="lg"
          className="h-11"
        >
          <Link
            to={ROUTES.events}
            search={{ lokalita: place.slug, okoli: "10" }}
          >
            Akce v okolí
          </Link>
        </Button>
      }
    />
  )
}
