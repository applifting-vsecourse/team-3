import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapYearChart } from "@/features/recap/components/RecapYearChart"
import { busiestMonths } from "@/features/recap/lib/recapCopy"

/** Rok v kostce: the year month by month and which one was the busiest. */
export function YearCard({ byMonth }: { byMonth: readonly number[] }) {
  return (
    <RecapCard
      visual={<RecapYearChart byMonth={byMonth} />}
      title="Měsíc po měsíci"
      line={busiestMonths(byMonth)}
    />
  )
}
