import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapBigNumber } from "@/features/recap/components/RecapBigNumber"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapPieces } from "@/features/recap/components/RecapPieces"
import { EVENTS, TURNOUT, unitOf } from "@/features/recap/lib/recapCopy"

/** What I organized: how many times someone came, and which of the events took place. */
export function OrganizingCard({ organizing }: { organizing: NonNullable<Recap["organizing"]> }) {
  const { organized, held, people, unfilled } = organizing
  return (
    <RecapCard
      visual={
        <div className="flex w-full flex-1 flex-col justify-evenly gap-6">
          <RecapBigNumber
            {...(held > 0
              ? { value: people, unit: unitOf(people, TURNOUT) }
              : { value: organized, unit: unitOf(organized, EVENTS) })}
          />
          <RecapPieces
            held={held}
            unfilled={unfilled}
          />
        </div>
      }
      kicker="Tvoje akce"
      title={held > 0 ? "Tohle vzniklo díky tobě" : "Tentokrát se to nesešlo"}
      line={
        unfilled > 0
          ? "Příště zkus poslat odkaz partě o něco dřív."
          : "Všechno, co vzniklo, se taky konalo."
      }
      actions={
        <Button
          asChild
          size="lg"
          className="h-12 text-base"
        >
          <Link to={ROUTES.newEvent}>Založit akci</Link>
        </Button>
      }
    />
  )
}
