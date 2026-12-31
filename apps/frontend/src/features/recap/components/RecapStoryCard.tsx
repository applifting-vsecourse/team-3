import type { ReactNode } from "react"

import type { Recap, RecapNext } from "@/features/recap/api/recapSchemas"
import {
  recapPlusOffer,
  type RecapCardId,
  type RecapPlusOffer,
} from "@/features/recap/lib/recapCards"
import type { RecapPlusLimits } from "@/features/recap/lib/recapCopy"

import { ActivityCard } from "./cards/ActivityCard"
import { BuddyCard } from "./cards/BuddyCard"
import { CrewCard } from "./cards/CrewCard"
import { IntroCard } from "./cards/IntroCard"
import { MissedCard } from "./cards/MissedCard"
import { NextCard } from "./cards/NextCard"
import { NumbersCard } from "./cards/NumbersCard"
import { OrganizingCard } from "./cards/OrganizingCard"
import { PersonaCard } from "./cards/PersonaCard"
import { PlaceCard } from "./cards/PlaceCard"
import { PlusBenefitCard } from "./cards/PlusBenefitCard"
import { PlusCard } from "./cards/PlusCard"
import { WelcomeCard } from "./cards/WelcomeCard"
import { YearCard } from "./cards/YearCard"

type RecapStoryCardProps = {
  card: RecapCardId
  recap: Recap
  /** The card's scene has a photo behind it. */
  hasPhoto: boolean
  goTo: (card: RecapCardId) => void
  onNext: () => void
  plusLimits: RecapPlusLimits | undefined
  renderJoin: (event: RecapNext) => ReactNode
  renderPlus: (offer: RecapPlusOffer) => ReactNode
  shareCard: ReactNode
}

/** One card of the story by its id: which component it is and what of the recap it gets. */
export function RecapStoryCard({
  card,
  recap,
  hasPhoto,
  goTo,
  onNext,
  plusLimits,
  renderJoin,
  renderPlus,
  shareCard,
}: RecapStoryCardProps) {
  const plusOffer = recapPlusOffer(recap)
  switch (card) {
    case "welcome":
      return (
        <WelcomeCard
          next={recap.next}
          onNext={() => goTo("next")}
        />
      )
    case "intro":
      return (
        <IntroCard
          recap={recap}
          onStart={() => goTo("persona")}
        />
      )
    case "persona":
      return (
        <PersonaCard
          recap={recap}
          onNext={onNext}
        />
      )
    case "numbers":
      return <NumbersCard recap={recap} />
    case "year":
      return <YearCard recap={recap} />
    case "activity":
      return (
        <ActivityCard
          activities={recap.activities}
          total={recap.numbers.events}
          firstTimes={recap.firstTimes}
        />
      )
    case "crew":
      return (
        <CrewCard
          recap={recap}
          onNext={() => goTo("next")}
        />
      )
    case "place":
      return <PlaceCard recap={recap} />
    case "missed":
      return <MissedCard events={recap.missed.events} />
    case "organizing":
      return recap.organizing ? <OrganizingCard organizing={recap.organizing} /> : null
    case "next":
      return (
        <NextCard
          events={recap.next}
          hasPhoto={hasPhoto}
          renderJoin={renderJoin}
        />
      )
    case "share":
      return shareCard
    case "buddy":
      return <BuddyCard recap={recap} />
    case "topping":
    case "promotion":
    case "membersOnly":
      return (
        <PlusBenefitCard
          benefit={card}
          recap={recap}
          limits={plusLimits}
          onNext={onNext}
          onSkip={() => goTo("share")}
        />
      )
    case "plus":
      return plusOffer ? (
        <PlusCard
          recap={recap}
          limits={plusLimits}
          action={renderPlus(plusOffer)}
          onNext={onNext}
        />
      ) : null
  }
}
