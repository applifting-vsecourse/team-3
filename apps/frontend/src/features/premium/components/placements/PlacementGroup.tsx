import { useId, useState } from "react"

import { Button } from "@/components/ui/button"

import type { Placement } from "@/features/premium/api/premiumSchemas"

import { PlacementRow } from "./PlacementRow"

type PlacementGroupProps = {
  title: string
  placements: Placement[]
  /** The rest is behind „Zobrazit starší (4)“; all of them without it. */
  previewCount?: number
  now: Date
}

/** „Právě běží“ or „Skončilo“ in the overview, left out while empty. */
export function PlacementGroup({
  title,
  placements,
  previewCount = placements.length,
  now,
}: PlacementGroupProps) {
  const headingId = useId()
  const listId = useId()
  const [isExpanded, setIsExpanded] = useState(false)
  if (placements.length === 0) return null
  const olderCount = placements.length - previewCount
  const shown = isExpanded ? placements : placements.slice(0, previewCount)
  return (
    <div className="flex flex-col items-start gap-1">
      <h3
        id={headingId}
        className="text-caption font-semibold text-muted-foreground"
      >
        {title}
      </h3>
      <ul
        id={listId}
        aria-labelledby={headingId}
        className="w-full"
      >
        {shown.map((placement) => (
          <PlacementRow
            key={placement.id}
            placement={placement}
            now={now}
          />
        ))}
      </ul>
      {/* a toggle, so the focus stays on it */}
      {olderCount > 0 ? (
        <Button
          variant="outline"
          size="lg"
          className="px-4"
          aria-expanded={isExpanded}
          aria-controls={listId}
          onClick={() => setIsExpanded((isOpen) => !isOpen)}
        >
          {isExpanded ? "Zobrazit méně" : `Zobrazit starší (${olderCount})`}
        </Button>
      ) : null}
    </div>
  )
}
