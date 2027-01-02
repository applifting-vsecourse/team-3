import { Check } from "lucide-react"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { PartnerChipGroup } from "@/features/partners/components/PartnerChipGroup"

const QUIET_CHIP =
  "inline-flex items-center rounded-full border border-input px-3 py-1 text-xs text-muted-foreground"

/** A card's interests: the ones we share are green with a tick, the rest quiet, then „+2“. */
export function PartnerCardInterests({
  title,
  interests,
  isShared = false,
  hiddenCount = 0,
}: {
  title: string
  interests: Partner["sharedInterests"]
  isShared?: boolean
  /** How many more the card has no room for. */
  hiddenCount?: number
}) {
  return (
    <PartnerChipGroup title={title}>
      {interests.map((interest) =>
        isShared ? (
          <li
            key={interest.id}
            className="inline-flex items-center gap-1 rounded-full border border-tile-border bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground"
          >
            <Check
              aria-hidden
              className="size-3.5"
            />
            {interest.name}
          </li>
        ) : (
          <li
            key={interest.id}
            className={QUIET_CHIP}
          >
            {interest.name}
          </li>
        ),
      )}
      {hiddenCount > 0 ? (
        <li className={QUIET_CHIP}>
          <span aria-hidden>+{hiddenCount}</span>
          <span className="sr-only">a další {hiddenCount}</span>
        </li>
      ) : null}
    </PartnerChipGroup>
  )
}
