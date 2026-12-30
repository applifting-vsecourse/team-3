import { SectionHeading } from "@/components/HomeSection/HomeSection"

import { type AdminStats } from "@/features/admin/api/statsApi"

import { StatsRanking } from "./StatsRanking"
import { WeeklyChart } from "./WeeklyChart"

export function StatsOrganizing({ stats }: { stats: AdminStats }) {
  return (
    <section
      aria-labelledby="stats-organizing"
      className="flex flex-col gap-6"
    >
      <SectionHeading
        id="stats-organizing"
        before="Jak se "
        keyword="pořádá"
      />
      <div className="grid gap-10 lg:grid-cols-3 lg:gap-12">
        <WeeklyChart weeks={stats.weekly} />
        <StatsRanking
          title="Nejčastější aktivity (30 dní)"
          rows={stats.activities}
          empty="Za 30 dní nikdo nic nezaložil."
        />
        <StatsRanking
          title="Kde se pořádá (30 dní)"
          rows={stats.places}
          empty="Za 30 dní nikdo nic nezaložil."
        />
      </div>
    </section>
  )
}
