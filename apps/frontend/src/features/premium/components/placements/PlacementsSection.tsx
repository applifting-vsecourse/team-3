import { useId } from "react"
import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"

import { placementsQueryOptions } from "@/features/premium/api/premiumQueryOptions"

import { EndedPlacements } from "./EndedPlacements"
import { PlacementRow } from "./PlacementRow"

/**
 * „Topované a promované akce“, the organizer's own overview: first what is over on an event
 * still short of people, with „Zviditelnit akci“, then what runs and until when with how many
 * people joined meanwhile, then what is over, folded. It stands on its own — it asks for its
 * data itself and needs only who looks — so the profile's tab places it as it is. Only for who
 * organizes an event; nothing while it loads, as only the answer says whether the
 * section is there at all.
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
  // the overview is an organizer's: without an event of my own there is none, also when I once
  // paid for one I handed over since
  if (overview.isPending || overview.data?.hasOwnEvent === false) return null
  const current = placements.filter(({ isRunning, canMakeVisible }) => isRunning || canMakeVisible)
  const ended = placements.filter(({ isRunning, canMakeVisible }) => !isRunning && !canMakeVisible)
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-4"
    >
      <h2
        id={headingId}
        className="type-feature"
      >
        Topované a promované <span className="highlight-keyword">akce</span>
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
        <div className="flex flex-col gap-3">
          {current.length > 0 ? (
            <ul
              aria-labelledby={headingId}
              className="flex flex-col gap-3"
            >
              {current.map((placement) => (
                <PlacementRow
                  key={placement.id}
                  placement={placement}
                  now={now}
                />
              ))}
            </ul>
          ) : null}
          <p className="text-sm text-muted-foreground">
            Noví lidé jsou ti, kdo se přihlásili od zapnutí.
          </p>
          <EndedPlacements
            placements={ended}
            now={now}
          />
        </div>
      )}
    </section>
  )
}
