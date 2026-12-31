import { useQuery } from "@tanstack/react-query"

import { isPremiumEnabled } from "@/config/env"
import { apiErrorCode } from "@/lib/api-client"

import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import { recapQueryOptions } from "@/features/recap/api/recapQueryOptions"
import { RecapStories } from "@/features/recap/components/RecapStories"
import { RecapStory } from "@/features/recap/components/RecapStory"
import { periodLabel, recapTitle } from "@/features/recap/lib/recapCopy"

import { RecapJoinButton } from "./RecapJoinButton"
import { RecapPlusButton } from "./RecapPlusButton"
import { RecapShareCard } from "./RecapShareCard"
import { RecapState } from "./RecapState"

type OpenRecapProps = {
  viewerId: string
  period: string
  /** The card in the address, so coming back from an event opens on it. */
  startCard?: string
  onCardChange?: (card: string) => void
  /** For tests; the app reads VITE_PREMIUM_ENABLED. */
  isPlusSold?: boolean
  onClose: () => void
}

/**
 * One recap open as a story, with what it takes from the other features: joining an event, the
 * invite to share and, on Free, the benefits of Plus before sharing. Nothing of the recap is locked.
 */
export function OpenRecap({
  viewerId,
  period,
  startCard,
  onCardChange,
  isPlusSold = isPremiumEnabled,
  onClose,
}: OpenRecapProps) {
  const recap = useQuery(recapQueryOptions(viewerId, period))
  // the offer's price and limit are the plans' own; asked for only where Plus is offered
  const plans = useQuery({
    ...plansQueryOptions(),
    enabled: isPlusSold && recap.data?.plan === "free",
  })
  if (recap.data) {
    return (
      <RecapStory
        recap={recap.data}
        startCard={startCard}
        onCardChange={onCardChange}
        isPlusSold={isPlusSold}
        plusLimits={
          plans.data
            ? {
                partnersPerDay: plans.data.friendRequestsPerDay,
                toppingsPerMonth: plans.data.plusToppingsPerMonth,
                promotionsPerMonth: plans.data.plusPromotionsPerMonth,
                promotionRadiusKm: plans.data.promotionRadiusKm,
              }
            : undefined
        }
        renderJoin={(event) => (
          <RecapJoinButton
            event={event}
            viewerId={viewerId}
          />
        )}
        renderPlus={({ context }) => (
          <RecapPlusButton
            viewerId={viewerId}
            context={context}
            monthPrice={plans.data?.prices.plus}
          />
        )}
        shareCard={
          <RecapShareCard
            recap={recap.data}
            viewerId={viewerId}
          />
        }
        onClose={onClose}
      />
    )
  }
  const code = apiErrorCode(recap.error)
  // an unreadable period in the address has no name either
  const isKnown = code !== "RECAP_NOT_FOUND"
  return (
    <RecapStories
      title={isKnown ? recapTitle(period) : "Měsíc v kostce"}
      label={isKnown ? periodLabel(period) : "Měsíc v kostce"}
      cards={["state"]}
      sceneOf={() => ({ ground: "dark" })}
      renderCard={() => (
        <RecapState
          isPending={recap.isPending}
          code={code}
          onRetry={() => void recap.refetch()}
          onClose={onClose}
        />
      )}
      onClose={onClose}
    />
  )
}
