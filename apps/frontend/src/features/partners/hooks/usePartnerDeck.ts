import { useEffect, useReducer, type RefObject } from "react"

import type { Partner, PartnerRadius } from "@/features/partners/api/partnersSchemas"
import type { Stamps } from "@/features/partners/components/PartnerDeck/deckMotion"
import { useDeckActions } from "@/features/partners/hooks/useDeckActions"
import { useDeckDrag } from "@/features/partners/hooks/useDeckDrag"
import { usePartnerDeckQueue } from "@/features/partners/hooks/usePartnerDeckQueue"
import { emptyDeck, moveDeck } from "@/features/partners/lib/partnerDeck"
import { deckStatus } from "@/features/partners/lib/partnerDeckStatus"

/** The deck's elements, made by the component that renders them. */
export type DeckRefs = {
  emptyHeadingRef: RefObject<HTMLHeadingElement | null>
  topRef: RefObject<HTMLDivElement | null>
  nextRef: RefObject<HTMLDivElement | null>
  stampsRef: RefObject<Stamps>
  skipButtonRef: RefObject<HTMLButtonElement | null>
  requestButtonRef: RefObject<HTMLButtonElement | null>
}

type Options = {
  viewerId: string
  radiusKm: PartnerRadius
  onFriendsChanged?: () => Promise<unknown>
  onMatch?: (partner: Partner) => void
}

/** Everything the deck decides: the people left, the actions on them and the swipe. */
export function usePartnerDeck(
  { viewerId, radiusKm, onFriendsChanged, onMatch }: Options,
  { emptyHeadingRef, topRef, nextRef, stampsRef, skipButtonRef, requestButtonRef }: DeckRefs,
) {
  const [state, dispatch] = useReducer(moveDeck, undefined, emptyDeck)
  const { query, firstPage, queue, current } = usePartnerDeckQueue(viewerId, radiusKm, state)
  const actions = useDeckActions({
    state,
    dispatch,
    queue,
    firstPage,
    topRef,
    skipButtonRef,
    requestButtonRef,
    onFriendsChanged,
    onMatch,
  })
  const { isLockedRef, canRequest, commit, hasActedRef } = actions
  const drag = useDeckDrag({ topRef, nextRef, stampsRef, isLockedRef, canRequest, commit })

  // the deck ran out under the user's hands: focus goes to what the page says now
  const isOut = query.isSuccess && !current && !query.hasNextPage
  useEffect(() => {
    if (isOut && hasActedRef.current) emptyHeadingRef.current?.focus({ preventScroll: true })
  }, [isOut, hasActedRef, emptyHeadingRef])

  // after a match: back to „Přidat“, also after a swipe; past the last card, to what the page says
  const restoreFocusAfterMatch = () =>
    (current ? requestButtonRef.current : emptyHeadingRef.current)?.focus({ preventScroll: true })

  const status = deckStatus({
    isError: query.isError,
    isPending: query.isPending,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    hasCard: Boolean(current),
  })
  return {
    message: actions.message,
    canRequest,
    request: actions.request,
    leaving: actions.leaving,
    clearLeaving: actions.clearLeaving,
    undo: actions.undo,
    sendSkip: actions.sendSkip,
    sendRequest: actions.sendRequest,
    state,
    query,
    firstPage,
    queue,
    current,
    status,
    drag,
    onKeyDown: actions.onKeyDown,
    restoreFocusAfterMatch,
  }
}
