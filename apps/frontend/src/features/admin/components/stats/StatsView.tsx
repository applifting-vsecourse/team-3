import { useQuery } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"

import { adminStatsQueryOptions } from "@/features/admin/api/statsApi"

import { StatsDecisions } from "./StatsDecisions"
import { StatsOrganizing } from "./StatsOrganizing"
import { StatsOverview } from "./StatsOverview"

/**
 * „Statistiky“ (#353, Figma S-03 / S-03d): how HobbyHub lives and how fast the superadmin
 * decides. No divider lines (Popis obrazovky): the sections stand apart by spacing.
 */
export function StatsView({ viewerId }: { viewerId: string }) {
  const query = useQuery(adminStatsQueryOptions(viewerId))
  if (query.isPending) {
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Načítám statistiky…
      </p>
    )
  }
  if (query.isError) {
    return <p className="text-destructive">Statistiky se nepodařilo načíst. Zkus to znovu.</p>
  }
  const stats = query.data
  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <StatsOverview stats={stats} />
      <StatsOrganizing stats={stats} />
      <StatsDecisions stats={stats} />
    </div>
  )
}
