import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCircles } from "@/features/recap/components/RecapCircles"
import { RecapStat } from "@/features/recap/components/RecapStat"
import { comparisonSentence, periodName } from "@/features/recap/lib/recapCopy"
import { recapStats } from "@/features/recap/lib/recapImageText"

/** The numbers in the logo's dots; the ring waits for the next event. With Plus, the comparison. */
export function NumbersCard({ recap }: { recap: Recap }) {
  return (
    <RecapCard
      visual={
        <RecapCircles
          dots={recapStats(recap).map((stat) => (
            <RecapStat
              key={stat.unit}
              {...stat}
            />
          ))}
          ring={
            <RecapStat
              value="+1"
              unit="příště?"
            />
          }
        />
      }
      title={`${periodName(recap.period)} v číslech`}
      line={
        recap.previous
          ? comparisonSentence(recap, recap.previous)
          : "V kroužku je místo na další akci."
      }
      actions={
        <Button
          asChild
          size="lg"
          className="h-11"
        >
          <Link to={ROUTES.events}>Najít další akce</Link>
        </Button>
      }
    />
  )
}
