import { useCallback, useRef, useState, type Dispatch, type RefObject } from "react"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { buzz, isReducedMotion } from "@/features/partners/lib/deckMotion"
import type { DeckAction } from "@/features/partners/lib/partnerDeck"
import { flingOf, type FlingStart, type Leaving } from "@/features/partners/lib/partnerFling"
import type { SwipeDirection } from "@/features/partners/lib/partnerGesture"

/** A double click must not skip two people: input waits this long after a commit. */
const INPUT_LOCK_MS = 200

type Options = {
  /** The top card first, then the next one. */
  queue: Partner[]
  canRequest: boolean
  /** „Přidat“ pressed with the day's limit used up: nothing is sent, the deck may offer Plus. */
  onRequestBlocked: () => void
  topRef: RefObject<HTMLDivElement | null>
  skipButtonRef: RefObject<HTMLButtonElement | null>
  requestButtonRef: RefObject<HTMLButtonElement | null>
  dispatch: Dispatch<DeckAction>
  send: Record<SwipeDirection, (partner: Partner, after: Partner | undefined) => void>
}

/**
 * The action itself: sent at once, the card flies off without waiting for the answer. `leaving`:
 * the cards still flying; `hasActedRef`: whether the user did anything yet.
 */
export function useDeckCommit({
  queue,
  canRequest,
  onRequestBlocked,
  topRef,
  dispatch,
  send,
  ...buttons
}: Options) {
  const [leaving, setLeaving] = useState<Leaving[]>([])
  const isLockedRef = useRef(false)
  const hasActedRef = useRef(false)
  const clearLeaving = useCallback(
    (id: string) => setLeaving((cards) => cards.filter(({ partner }) => partner.id !== id)),
    [],
  )

  const commit = (direction: SwipeDirection, start: FlingStart) => {
    const partner = queue[0]
    const element = topRef.current
    if (!partner || isLockedRef.current) return
    if (direction === "request" && !canRequest) return onRequestBlocked()
    // the name link inside the card would go with it: the focus moves to the matching button
    if (element?.contains(document.activeElement)) {
      const button = direction === "skip" ? buttons.skipButtonRef : buttons.requestButtonRef
      button.current?.focus({ preventScroll: true })
    }
    isLockedRef.current = true
    hasActedRef.current = true
    window.setTimeout(() => {
      isLockedRef.current = false
    }, INPUT_LOCK_MS)
    const fling = flingOf(direction, start, {
      cardWidth: element && element.offsetWidth > 0 ? element.offsetWidth : 400,
      viewportWidth: window.innerWidth,
      isReducedMotion: isReducedMotion(),
    })
    setLeaving((cards) => [...cards, { partner, direction, ...fling }])
    buzz(15)
    dispatch({ type: direction, partner })
    send[direction](partner, queue[1])
  }

  return { commit, leaving, clearLeaving, isLockedRef, hasActedRef }
}
