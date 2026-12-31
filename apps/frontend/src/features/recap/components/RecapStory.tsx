import type { ReactNode } from "react"

import type { Recap, RecapNext } from "@/features/recap/api/recapSchemas"
import { recapCards, type RecapCardId, type RecapPlusOffer } from "@/features/recap/lib/recapCards"
import { periodLabel, recapTitle, type RecapPlusLimits } from "@/features/recap/lib/recapCopy"
import { recapScene } from "@/features/recap/lib/recapScene"

import { RecapStories } from "./RecapStories"
import { RecapStoryCard } from "./RecapStoryCard"

export type RecapStoryProps = {
  recap: Recap
  /** The card to open on, and the one now open: the address keeps it. */
  startCard?: string
  onCardChange?: (card: RecapCardId) => void
  isPlusSold: boolean
  /** Benefit counts come from the same plan as the price. */
  plusLimits?: RecapPlusLimits
  /** „Jdu“, from the events feature: the route puts it in, as the next two. */
  renderJoin: (event: RecapNext) => ReactNode
  renderPlus: (offer: RecapPlusOffer) => ReactNode
  shareCard: ReactNode
  onClose: () => void
}

/** Měsíc v kostce: the cards of one recap put together. */
export function RecapStory({
  recap,
  startCard,
  onCardChange,
  isPlusSold,
  plusLimits,
  renderJoin,
  renderPlus,
  shareCard,
  onClose,
}: RecapStoryProps) {
  const cards = recapCards(recap, { isPlusSold })
  const sceneOf = (card: RecapCardId) => recapScene(card, recap)
  const hasPhoto = (card: RecapCardId) => Boolean(sceneOf(card).photo)
  const renderCard = (card: RecapCardId, goTo: (card: RecapCardId) => void): ReactNode => (
    <RecapStoryCard
      card={card}
      recap={recap}
      hasPhoto={hasPhoto(card)}
      goTo={goTo}
      onNext={() => {
        const next = cards[cards.indexOf(card) + 1]
        if (next) goTo(next)
      }}
      plusLimits={plusLimits}
      renderJoin={renderJoin}
      renderPlus={renderPlus}
      shareCard={shareCard}
    />
  )
  return (
    <RecapStories
      title={recapTitle(recap.period)}
      label={periodLabel(recap.period)}
      cards={cards}
      sceneOf={sceneOf}
      renderCard={renderCard}
      startCard={startCard}
      onCardChange={onCardChange}
      onClose={onClose}
    />
  )
}
