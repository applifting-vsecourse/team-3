import type { ReactNode, RefObject } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

import type { PartnerRadius } from "@/features/partners/api/partnersSchemas"
import { PartnersEmpty, PartnersError } from "@/features/partners/components/PartnersEmpty"
import { DECK_LAYER, DECK_PHOTO } from "@/features/partners/lib/deckLayout"
import type { DeckStatus } from "@/features/partners/lib/partnerDeckStatus"

type DeckBodyProps = {
  status: DeckStatus
  onRetry: () => void
  /** Where the focus goes when the deck runs out under the user's hands. */
  emptyHeadingRef: RefObject<HTMLHeadingElement | null>
  radiusKm: PartnerRadius
  onWiden: (radius: PartnerRadius) => void
  /** The cards, shown while there is one. */
  children: ReactNode
}

/** What stands where the cards are: the cards, or why there are none. */
export function DeckBody({ status, onRetry, emptyHeadingRef, ...props }: DeckBodyProps) {
  if (status === "failed") return <PartnersError onRetry={onRetry} />
  if (status === "loading") {
    return (
      <div
        role="status"
        aria-label="Načítám lidi z okolí"
        className={cn(
          "flex flex-col gap-4 lg:gap-0 lg:overflow-hidden lg:rounded-2xl lg:border lg:border-card-border lg:bg-card",
          DECK_LAYER,
        )}
      >
        <Skeleton
          className={cn("w-full rounded-2xl lg:row-span-full lg:rounded-none", DECK_PHOTO)}
        />
        <Skeleton className="h-20 rounded-2xl lg:m-8" />
      </div>
    )
  }
  if (status === "empty") {
    return (
      <PartnersEmpty
        ref={emptyHeadingRef}
        radiusKm={props.radiusKm}
        onWiden={props.onWiden}
      />
    )
  }
  return props.children
}
