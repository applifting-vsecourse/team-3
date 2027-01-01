import { useEffect, useReducer, useRef, type RefObject } from "react"

import { isPremiumEnabled } from "@/config/env"

import type { Partner, PartnerRadius } from "@/features/partners/api/partnersSchemas"
import { useDeckActions } from "@/features/partners/hooks/useDeckActions"
import { useDeckDrag } from "@/features/partners/hooks/useDeckDrag"
import { usePartnerDeckQueue } from "@/features/partners/hooks/usePartnerDeckQueue"
import type { Stamps } from "@/features/partners/lib/deckMotion"
import { emptyDeck, isPlusOffered, moveDeck } from "@/features/partners/lib/partnerDeck"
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
  /** „Přidat“ — the button, the key or the swipe — with the day's limit used up on Free. */
  onPlusOffer?: (opener: HTMLElement | null) => void
}

/** Everything the deck decides: the people left, the actions on them and the swipe. */
export function usePartnerDeck(
  { viewerId, radiusKm, onFriendsChanged, onMatch, onPlusOffer }: Options,
  { emptyHeadingRef, topRef, nextRef, stampsRef, skipButtonRef, requestButtonRef }: DeckRefs,
) {
  const [state, dispatch] = useReducer(moveDeck, undefined, emptyDeck)
  const { query, firstPage, queue, current } = usePartnerDeckQueue(viewerId, radiusKm, state)
  const canOfferPlus =
    Boolean(onPlusOffer) && isPlusOffered(firstPage?.limit.plan ?? "free", isPremiumEnabled)
  const openedOffer = useRef(false)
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
    onRequestBlocked: () => {
      // „Přidat“ also after a swipe or the key: the focus comes back to the button for it
      const opener = requestButtonRef.current
      if (!canOfferPlus || !opener) return false
      openedOffer.current = true
      onPlusOffer?.(opener)
      return true
    },
  })
  const { isLockedRef, canRequest, commit, hasActedRef } = actions
  const drag = useDeckDrag({ topRef, nextRef, stampsRef, isLockedRef, canRequest, commit })

  // A refresh (e.g. at midnight) can remove the offer without a dialog close event.
  // Forget its opener so reaching the limit again never opens it by itself.
  const isOfferAvailable = canOfferPlus && Boolean(current) && !canRequest
  useEffect(() => {
    if (!isOfferAvailable) return
    return () => {
      if (!openedOffer.current) return
      openedOffer.current = false
      onPlusOffer?.(null)
    }
  }, [isOfferAvailable, onPlusOffer])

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
    canOfferPlus,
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
