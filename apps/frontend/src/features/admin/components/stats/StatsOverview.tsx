import { type AdminStats } from "@/features/admin/api/statsApi"
import {
  newEventsLine,
  openReportsLine,
  resolutionLabel,
  usersLine,
  weekChangeLabel,
} from "@/features/admin/lib/stats"

import { StatsFigure } from "./StatsFigure"

export function StatsOverview({ stats }: { stats: AdminStats }) {
  const now = new Date()
  return (
    <section aria-label="Přehled">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-5">
        <StatsFigure
          label="Otevřená nahlášení"
          value={stats.openReports.count}
          note={openReportsLine(stats.openReports, now)}
        />
        <StatsFigure
          label="Akce tento týden"
          value={stats.eventsThisWeek.count}
          note={weekChangeLabel(stats.eventsThisWeek)}
        />
        <StatsFigure
          label="Nové akce za 7 dní"
          value={stats.newEvents.count}
          note={newEventsLine(stats.newEvents)}
        />
        <StatsFigure
          label="Noví uživatelé za 7 dní"
          value={stats.newUsers.count}
          note={usersLine(stats.newUsers)}
        />
        <StatsFigure
          label="Vyřízení nahlášení"
          value={resolutionLabel(stats.resolution.averageHours)}
          note="průměr za 30 dní · cíl do 2 dnů"
        />
      </dl>
    </section>
  )
}
