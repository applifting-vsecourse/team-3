import { useId } from "react"
import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"

import { placementsQueryOptions } from "@/features/premium/api/premiumQueryOptions"

import { PlacementGroup } from "./PlacementGroup"

/** The latest two that are over; a year of topping would push the page away. */
const ENDED_PREVIEW_COUNT = 2

/**
 * „Topované a promované akce“ in Můj profil › O mně: what I pay for and until when, then what is
 * over, the newest first. Only for who organizes or paid for an event; nothing while it loads, as only the
 * answer says whether the section is there at all.
 */
export function PlacementsSection({
  viewerId,
  now = new Date(),
}: {
  viewerId: string
  /** For tests. */
  now?: Date
}) {
  const headingId = useId()
  const overview = useQuery(placementsQueryOptions(viewerId))
  const placements = overview.data?.placements ?? []
  // what I paid for stays here also after I handed the group with the event over
  const hasNothing = overview.data?.hasOwnEvent === false && placements.length === 0
  if (overview.isPending || hasNothing) return null
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-3"
    >
      <h2
        id={headingId}
        className="type-card-heading"
      >
        Topované a promované akce
      </h2>
      {!overview.data ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">Přehled se nepodařilo načíst.</p>
          <Button
            variant="outline"
            size="lg"
            onClick={() => void overview.refetch()}
          >
            <RefreshCw aria-hidden />
            Zkusit znovu
          </Button>
        </div>
      ) : placements.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Zatím nic netopuješ ani nepromuješ. Zapneš to v detailu své akce.
        </p>
      ) : (
        <>
          <PlacementGroup
            title="Právě běží"
            placements={placements.filter(({ isRunning }) => isRunning)}
            now={now}
          />
          <PlacementGroup
            title="Skončilo"
            placements={placements.filter(({ isRunning }) => !isRunning)}
            previewCount={ENDED_PREVIEW_COUNT}
            now={now}
          />
        </>
      )}
    </section>
  )
}
