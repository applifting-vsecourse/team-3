import { useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { isPremiumEnabled } from "@/config/env"
import { apiErrorCode } from "@/lib/api-client"

import { recapQueryOptions } from "@/features/recap/api/recapQueryOptions"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapStories } from "@/features/recap/components/RecapStories"
import { RecapStory } from "@/features/recap/components/RecapStory"
import { periodLabel, recapTitle } from "@/features/recap/lib/recapCopy"

import { RecapJoinButton } from "./RecapJoinButton"
import { RecapPlusButton } from "./RecapPlusButton"
import { RecapShareCard } from "./RecapShareCard"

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
 * invite to share and Plus. A year without Plus shows what it would hold, with the way to it.
 */
export function OpenRecap({
  viewerId,
  period,
  startCard,
  onCardChange,
  isPlusSold = isPremiumEnabled,
  onClose,
}: OpenRecapProps) {
  const [joinedIds, setJoinedIds] = useState<readonly string[]>([])
  const recap = useQuery(recapQueryOptions(viewerId, period))
  if (recap.data) {
    return (
      <RecapStory
        recap={recap.data}
        startCard={startCard}
        onCardChange={onCardChange}
        isPlusSold={isPlusSold}
        renderJoin={(event) => (
          <RecapJoinButton
            event={event}
            viewerId={viewerId}
            isJoined={joinedIds.includes(event.id)}
            onJoined={() => setJoinedIds((ids) => [...ids, event.id])}
          />
        )}
        renderPlus={({ context }) => (
          <RecapPlusButton
            viewerId={viewerId}
            context={context}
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
  const state = recap.isPending ? (
    <div
      aria-busy
      aria-label="Načítám přehled"
      className="flex flex-1 flex-col justify-end gap-3 p-5"
    >
      <Skeleton className="h-10 w-3/4 bg-hero-pattern" />
      <Skeleton className="h-6 bg-hero-pattern" />
    </div>
  ) : code === "PLUS_REQUIRED" ? (
    <RecapCard
      title="Celý rok na pár kartách"
      line="Všechny akce, lidi a místa za rok a graf měsíc po měsíci. Rok v kostce je v tarifu Plus."
      actions={
        <RecapPlusButton
          viewerId={viewerId}
          context="recap"
        />
      }
    />
  ) : code === "RECAP_NOT_FOUND" ? (
    <RecapCard
      title="Tenhle přehled neexistuje"
      line="Vyber si ze seznamu některý z měsíců, které už skončily."
      actions={
        <Button
          size="lg"
          className="h-11"
          onClick={onClose}
        >
          Zobrazit měsíce
        </Button>
      }
    />
  ) : (
    <RecapCard
      title="Přehled se nepodařilo načíst"
      line="Zkus to za chvíli znovu."
      actions={
        <Button
          size="lg"
          className="h-11"
          onClick={() => void recap.refetch()}
        >
          Zkusit znovu
        </Button>
      }
    />
  )
  // an unreadable period in the address has no name either
  const isKnown = code !== "RECAP_NOT_FOUND"
  return (
    <RecapStories
      title={isKnown ? recapTitle(period) : "Měsíc v kostce"}
      label={isKnown ? periodLabel(period) : "Měsíc v kostce"}
      cards={["state"]}
      renderCard={() => state}
      onClose={onClose}
    />
  )
}
