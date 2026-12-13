import { useLayoutEffect, useRef } from "react"

import { cn } from "@/lib/utils"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { PartnerCard } from "@/features/partners/components/PartnerCard"
import { FLY_EASING } from "@/features/partners/components/PartnerDeck/deckMotion"
import { DeckStamps } from "@/features/partners/components/PartnerDeck/DeckStamps"
import type { Fling } from "@/features/partners/lib/partnerFling"
import type { SwipeDirection } from "@/features/partners/lib/partnerGesture"

/** A card on its way off; the deck has moved on underneath already. */
export type Leaving = Fling & { partner: Partner; direction: SwipeDirection }

/**
 * The card on its way off: from where the drag let go (or the middle, for a button or a key),
 * out past the screen's edge, its stamp fully on. It floats, so it has the shadow. Under reduced
 * motion it fades where it is instead. Without the Web Animations API (tests) it is gone at once.
 */
export function LeavingCard({
  leaving,
  onDone,
}: {
  leaving: Leaving
  onDone: (id: string) => void
}) {
  const element = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = element.current
    const id = leaving.partner.id
    if (!node || typeof node.animate !== "function") {
      onDone(id)
      return
    }
    const animation = node.animate(
      leaving.isFade
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ transform: leaving.from }, { transform: leaving.to }],
      { duration: leaving.durationMs, easing: FLY_EASING, fill: "forwards" },
    )
    animation.onfinish = () => onDone(id)
    return () => animation.cancel()
  }, [leaving, onDone])
  return (
    <div
      ref={element}
      aria-hidden
      inert
      style={{ transform: leaving.from }}
      className={cn(
        "hh-deck-card pointer-events-none absolute inset-x-0 top-0 z-20 rounded-2xl",
        !leaving.isFade && "shadow-lg",
      )}
    >
      <PartnerCard
        partner={leaving.partner}
        isInteractive={false}
      />
      <DeckStamps shown={leaving.direction} />
    </div>
  )
}
