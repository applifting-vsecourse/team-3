export type DeckStatus = "failed" | "loading" | "empty" | "cards"

type DeckLoad = {
  isError: boolean
  isPending: boolean
  hasNextPage: boolean
  isFetchingNextPage: boolean
  hasCard: boolean
}

/**
 * What stands where the cards are. A card already there stays through a failed refetch; with no
 * card left, more pages on the way still mean loading, not an empty deck.
 */
export function deckStatus(load: DeckLoad): DeckStatus {
  if (load.isError && !load.hasCard) return "failed"
  if (load.isPending) return "loading"
  if (load.hasCard) return "cards"
  return load.hasNextPage || load.isFetchingNextPage ? "loading" : "empty"
}
