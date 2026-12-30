import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCircles } from "@/features/recap/components/RecapCircles"
import { RecapStat } from "@/features/recap/components/RecapStat"
import { EVENTS, PEOPLE, unfilledSentence, unitOf } from "@/features/recap/lib/recapCopy"

/** What I organized: how many took place, how many people came, what didn't fill. */
export function OrganizingCard({ organizing }: { organizing: NonNullable<Recap["organizing"]> }) {
  const { organized, held, people, unfilled } = organizing
  return (
    <RecapCard
      visual={
        <RecapCircles
          dots={[
            <RecapStat
              key="organized"
              value={organized}
              unit={unitOf(organized, EVENTS)}
            />,
            <RecapStat
              key="held"
              value={held}
              unit="se konalo"
            />,
            <RecapStat
              key="people"
              value={people}
              unit={unitOf(people, PEOPLE)}
            />,
          ]}
        />
      }
      title={held > 0 ? "Tohle vzniklo díky tobě" : "Tentokrát se to nesešlo"}
      line={
        unfilled > 0
          ? `${unfilledSentence(unfilled)} Zkus dát vědět dřív a poslat odkaz partě.`
          : "Všechno se naplnilo. Lidi čekají na další."
      }
      actions={
        <Button
          asChild
          size="lg"
          className="h-11"
        >
          <Link to={ROUTES.newEvent}>Založit akci</Link>
        </Button>
      }
    />
  )
}
