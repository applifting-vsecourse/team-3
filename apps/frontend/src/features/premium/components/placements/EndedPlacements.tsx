import { useId, useState } from "react"
import { ChevronDown, ChevronUp } from "lucide-react"

import { Button } from "@/components/ui/button"

import type { Placement } from "@/features/premium/api/premiumSchemas"

import { PlacementRow } from "./PlacementRow"

/**
 * What is over, folded under „Zobrazit skončené“: a year of topping would push the page away.
 * A toggle, so the focus stays on it. Nothing without an ended one.
 */
export function EndedPlacements({ placements, now }: { placements: Placement[]; now: Date }) {
  const listId = useId()
  const [isExpanded, setIsExpanded] = useState(false)
  if (placements.length === 0) return null
  const Chevron = isExpanded ? ChevronUp : ChevronDown
  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        variant="ghost"
        size="lg"
        className="h-11 px-0 font-semibold hover:bg-transparent hover:underline"
        aria-expanded={isExpanded}
        aria-controls={listId}
        onClick={() => setIsExpanded((isOpen) => !isOpen)}
      >
        {isExpanded ? "Skrýt skončené" : "Zobrazit skončené"}
        <Chevron aria-hidden />
      </Button>
      <ul
        id={listId}
        aria-label="Skončené"
        hidden={!isExpanded}
        className="flex w-full flex-col gap-3"
      >
        {isExpanded
          ? placements.map((placement) => (
              <PlacementRow
                key={placement.id}
                placement={placement}
                now={now}
              />
            ))
          : null}
      </ul>
    </div>
  )
}
