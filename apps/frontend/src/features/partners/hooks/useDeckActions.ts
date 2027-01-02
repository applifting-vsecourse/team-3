import { useLayoutEffect, useRef, useState, type Dispatch, type RefObject } from "react"

import type { Partner, PartnerPage } from "@/features/partners/api/partnersSchemas"
import { useDeckCommit } from "@/features/partners/hooks/useDeckCommit"
import { useDeckRequest } from "@/features/partners/hooks/useDeckRequest"
import { useDeckSkip } from "@/features/partners/hooks/useDeckSkip"
import { flyBackIn } from "@/features/partners/lib/deckMotion"
import type { DeckAction, DeckState } from "@/features/partners/lib/partnerDeck"

/** A button or a key: the card leaves from the middle. */
const FROM_MIDDLE = { dx: 0, dy: 0, vx: 0 }

type Options = {
  state: DeckState
  dispatch: Dispatch<DeckAction>
  queue: Partner[]
  firstPage: PartnerPage | undefined
  topRef: RefObject<HTMLDivElement | null>
  skipButtonRef: RefObject<HTMLButtonElement | null>
  requestButtonRef: RefObject<HTMLButtonElement | null>
  onFriendsChanged?: () => Promise<unknown>
  onMatch?: (partner: Partner) => void
  onRequestBlocked: () => boolean
}

/**
 * „Teď ne“ · „Vrátit“ · „Přidat“ and their keys. `message`: what the live region says happened
 * and who is next.
 */
export function useDeckActions({ state, dispatch, queue, firstPage, topRef, ...options }: Options) {
  const [message, setMessage] = useState("")
  /** The card „Vrátit“ brings back, to fly in from the side it left. */
  const returning = useRef<string | null>(null)
  const current = queue[0]
  const request = useDeckRequest({
    dispatch,
    say: setMessage,
    firstPage,
    pageLeft: firstPage?.limit.left ?? 0,
    onRequestBlocked: options.onRequestBlocked,
    onFriendsChanged: options.onFriendsChanged,
    onMatch: options.onMatch,
  })
  const skip = useDeckSkip(dispatch, setMessage)
  const canRequest = Boolean(current) && (request.left > 0 || current?.hasRequestedMe === true)
  const deck = useDeckCommit({
    queue,
    canRequest,
    onRequestBlocked: options.onRequestBlocked,
    topRef,
    skipButtonRef: options.skipButtonRef,
    requestButtonRef: options.requestButtonRef,
    dispatch,
    send: { skip: skip.send, request: request.send },
  })

  // the card that was second grows into the top one; what a drag left on it is cleared
  useLayoutEffect(() => {
    const element = topRef.current
    if (!element) return
    element.style.transform = ""
    element.style.transition = ""
    if (returning.current !== current?.id) return
    returning.current = null
    flyBackIn(element)
  }, [current?.id, topRef])

  const undo = () => {
    const partner = state.undoable
    // not locked: the lock only stops a double click from skipping two people
    if (!partner) return
    returning.current = partner.id
    skip.undo(partner)
  }
  const sendSkip = () => deck.commit("skip", FROM_MIDDLE)
  const sendRequest = () => deck.commit("request", FROM_MIDDLE)

  const onKeyDown = (event: KeyboardEvent) => {
    if (request.match || event.altKey || event.ctrlKey || event.metaKey) return
    const action =
      event.key === "ArrowLeft" && current
        ? sendSkip
        : event.key === "ArrowRight" && current
          ? sendRequest
          : event.key === "Backspace" && state.undoable
            ? undo
            : null
    if (!action) return
    event.preventDefault()
    action()
  }

  return { ...deck, message, canRequest, request, undo, sendSkip, sendRequest, onKeyDown }
}
