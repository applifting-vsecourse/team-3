import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapBigNumber } from "@/features/recap/components/RecapBigNumber"
import { RecapCalendar } from "@/features/recap/components/RecapCalendar"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapStat } from "@/features/recap/components/RecapStat"
import { comparisonSentence, periodName } from "@/features/recap/lib/recapCopy"
import { recapStats } from "@/features/recap/lib/recapImageText"

/** How many events, the month's calendar with them, then the rest and the comparison with the period before. */
export function NumbersCard({ recap }: { recap: Recap }) {
  const [events, ...others] = recapStats(recap)
  return (
    <RecapCard
      visual={
        <div className="flex w-full flex-1 flex-col justify-evenly gap-4">
          {events ? <RecapBigNumber {...events} /> : null}
          {recap.days ? (
            <RecapCalendar
              period={recap.period}
              days={recap.days}
            />
          ) : null}
        </div>
      }
      kicker="Akce s tvojí potvrzenou účastí"
      title={`${periodName(recap.period)} v číslech`}
      line={recap.previous ? comparisonSentence(recap, recap.previous) : null}
      actions={
        <Button
          asChild
          size="lg"
          className="h-12 text-base"
        >
          <Link to={ROUTES.events}>Najít další akce</Link>
        </Button>
      }
    >
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {others.map((stat) => (
          <RecapStat
            key={stat.unit}
            {...stat}
          />
        ))}
      </div>
    </RecapCard>
  )
}
