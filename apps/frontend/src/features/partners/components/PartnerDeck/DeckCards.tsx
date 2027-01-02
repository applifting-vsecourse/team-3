import type { ComponentProps, RefObject } from "react"

import { cn } from "@/lib/utils"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { PartnerCard } from "@/features/partners/components/PartnerCard"
import { DeckStamps } from "@/features/partners/components/PartnerDeck/DeckStamps"
import { LeavingCard } from "@/features/partners/components/PartnerDeck/LeavingCard"
import { DECK_LAYER } from "@/features/partners/lib/deckLayout"
import type { Stamps } from "@/features/partners/lib/deckMotion"
import type { Leaving } from "@/features/partners/lib/partnerFling"

type DeckCardsProps = {
  /** The top card first, then the one under it. */
  cards: Partner[]
  nameId: string
  topRef: RefObject<HTMLDivElement | null>
  nextRef: RefObject<HTMLDivElement | null>
  stampsRef: RefObject<Stamps>
  /** The swipe's pointer handlers, on the top card. */
  drag: ComponentProps<"div">
  leaving: Leaving[]
  onLeft: (id: string) => void
}

/** The top card to swipe, the next one under it, and the cards still flying off. */
export function DeckCards({
  cards,
  nameId,
  topRef,
  nextRef,
  stampsRef,
  drag,
  leaving,
  onLeft,
}: DeckCardsProps) {
  return (
    <div className={cn("hh-deck-arrive relative grid", DECK_LAYER)}>
      {/* one list keyed by person, the top card first: the second one stays the same element
          when it moves up, so it grows into place instead of appearing */}
      {cards.map((partner, index) =>
        index === 0 ? (
          <div
            key={partner.id}
            ref={topRef}
            {...drag}
            className={cn(
              "hh-deck-card relative z-10 rounded-2xl select-none [grid-area:1/1] data-[dragging]:cursor-grabbing data-[dragging]:shadow-lg",
              DECK_LAYER,
            )}
          >
            <PartnerCard
              partner={partner}
              nameId={nameId}
            />
            <DeckStamps
              isAccepting={partner.hasRequestedMe}
              requestRef={(element) => {
                stampsRef.current.request = element
              }}
              skipRef={(element) => {
                stampsRef.current.skip = element
              }}
            />
          </div>
        ) : (
          <div
            key={partner.id}
            ref={nextRef}
            inert
            aria-hidden
            className={cn("hh-deck-card hh-deck-next rounded-2xl [grid-area:1/1]", DECK_LAYER)}
          >
            <PartnerCard
              partner={partner}
              isInteractive={false}
            />
          </div>
        ),
      )}
      {leaving.map((card) => (
        <LeavingCard
          key={`leaving-${card.partner.id}`}
          leaving={card}
          onDone={onLeft}
        />
      ))}
    </div>
  )
}
