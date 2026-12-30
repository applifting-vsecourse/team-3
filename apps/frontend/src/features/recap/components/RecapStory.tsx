import type { ReactNode } from "react"

import type { Recap, RecapNext } from "@/features/recap/api/recapSchemas"
import {
  recapCards,
  recapPlusOffer,
  type RecapCardId,
  type RecapPlusOffer,
} from "@/features/recap/lib/recapCards"
import { periodLabel, recapTitle } from "@/features/recap/lib/recapCopy"

import { ActivityCard } from "./cards/ActivityCard"
import { CrewCard } from "./cards/CrewCard"
import { IntroCard } from "./cards/IntroCard"
import { MissedCard } from "./cards/MissedCard"
import { NextCard } from "./cards/NextCard"
import { NumbersCard } from "./cards/NumbersCard"
import { OrganizingCard } from "./cards/OrganizingCard"
import { PersonaCard } from "./cards/PersonaCard"
import { PlaceCard } from "./cards/PlaceCard"
import { PlusCard } from "./cards/PlusCard"
import { WelcomeCard } from "./cards/WelcomeCard"
import { YearCard } from "./cards/YearCard"
import { RecapStories } from "./RecapStories"

export type RecapStoryProps = {
  recap: Recap
  /** The card to open on, and the one now open: the address keeps it. */
  startCard?: string
  onCardChange?: (card: RecapCardId) => void
  isPlusSold: boolean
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
  renderJoin,
  renderPlus,
  shareCard,
  onClose,
}: RecapStoryProps) {
  const offer = recapPlusOffer(recap)
  const renderCard = (card: RecapCardId, goTo: (card: RecapCardId) => void): ReactNode => {
    switch (card) {
      case "welcome":
        return <WelcomeCard />
      case "intro":
        return <IntroCard recap={recap} />
      case "persona":
        return (
          <PersonaCard
            recap={recap}
            onShare={() => goTo("share")}
          />
        )
      case "numbers":
        return <NumbersCard recap={recap} />
      case "year":
        return recap.byMonth ? <YearCard byMonth={recap.byMonth} /> : null
      case "activity":
        return recap.topActivity ? (
          <ActivityCard
            top={recap.topActivity}
            total={recap.numbers.events}
            firstTimes={recap.firstTimes}
          />
        ) : null
      case "crew":
        return <CrewCard recap={recap} />
      case "place":
        return recap.topPlace ? (
          <PlaceCard
            place={recap.topPlace}
            travelledKm={recap.travelledKm}
          />
        ) : null
      case "missed":
        return <MissedCard events={recap.missed.events} />
      case "organizing":
        return recap.organizing ? <OrganizingCard organizing={recap.organizing} /> : null
      case "next":
        return (
          <NextCard
            events={recap.next}
            renderJoin={renderJoin}
          />
        )
      case "share":
        return shareCard
      case "plus":
        return offer ? (
          <PlusCard
            offer={offer}
            action={renderPlus(offer)}
          />
        ) : null
    }
  }
  return (
    <RecapStories
      title={recapTitle(recap.period)}
      label={periodLabel(recap.period)}
      cards={recapCards(recap, { isPlusSold })}
      renderCard={renderCard}
      startCard={startCard}
      onCardChange={onCardChange}
      onClose={onClose}
    />
  )
}
