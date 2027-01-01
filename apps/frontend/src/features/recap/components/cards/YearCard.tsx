import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapYearChart } from "@/features/recap/components/RecapYearChart"
import { busiestMonths, MONTH_NAMES } from "@/features/recap/lib/recapCopy"

/** Rok v kostce: the year month by month, and the way into its busiest one (of a tie the last). */
export function YearCard({ recap: { period, byMonth } }: { recap: Recap }) {
  if (!byMonth) return null
  const busiest = byMonth.lastIndexOf(Math.max(...byMonth))
  return (
    <RecapCard
      visual={<RecapYearChart byMonth={byMonth} />}
      kicker="Akce s tvojí potvrzenou účastí"
      title="Měsíc po měsíci"
      line={busiestMonths(byMonth)}
      actions={
        <Button
          asChild
          size="lg"
          className="h-12 text-base"
        >
          <Link
            to={ROUTES.recap}
            params={{ period: `${period}-${String(busiest + 1).padStart(2, "0")}` }}
          >
            {`Otevřít ${MONTH_NAMES[busiest]}`}
          </Link>
        </Button>
      }
    />
  )
}
