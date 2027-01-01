import { SectionHeading } from "@/components/HomeSection/HomeSection"

import { type AdminStats } from "@/features/admin/api/statsApi"
import { decisionsLine, percentOf } from "@/features/admin/lib/stats"

import { StatsFigure } from "./StatsFigure"
import { StatsLastAction } from "./StatsLastAction"

export function StatsDecisions({ stats }: { stats: AdminStats }) {
  const { decisions, resolution, lastAction } = stats
  const reverted = percentOf(decisions.reverted, decisions.total)
  const withinGoal = percentOf(resolution.withinGoal, resolution.total)
  return (
    <section
      aria-labelledby="stats-decisions"
      className="flex flex-col gap-6"
    >
      <SectionHeading
        id="stats-decisions"
        before="Jak "
        keyword="rozhoduješ"
      />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-3">
        <StatsFigure
          label="Zásahy za 30 dní"
          value={decisions.total}
          note={decisionsLine(decisions) || "žádný zásah"}
        />
        <StatsFigure
          label="Vráceno"
          value={decisions.reverted}
          note={reverted === null ? null : `${reverted} % zásahů`}
        />
        <StatsFigure
          label="Vyřízeno do 2 dnů"
          value={withinGoal === null ? "–" : `${withinGoal} %`}
          note={
            resolution.total === 0
              ? "za 30 dní nic nevyřízeno"
              : `z ${resolution.total} nahlášení za 30 dní`
          }
        />
      </dl>
      <StatsLastAction item={lastAction} />
    </section>
  )
}
