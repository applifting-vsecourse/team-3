import { useId, useRef, type ReactNode } from "react"

import { cn } from "@/lib/utils"

import type { Partner, PartnerRadius } from "@/features/partners/api/partnersSchemas"
import { DeckBody } from "@/features/partners/components/PartnerDeck/DeckBody"
import { DeckCards } from "@/features/partners/components/PartnerDeck/DeckCards"
import { DeckControls } from "@/features/partners/components/PartnerDeck/DeckControls"
import { PartnerMatch } from "@/features/partners/components/PartnerMatch"
import { PartnersHidden, PartnersSetup } from "@/features/partners/components/PartnersEmpty"
import { useDeckKeys } from "@/features/partners/hooks/useDeckKeys"
import { useShowMe } from "@/features/partners/hooks/usePartnerActions"
import { usePartnerDeck } from "@/features/partners/hooks/usePartnerDeck"
import { DECK_GRID } from "@/features/partners/lib/deckLayout"
import type { Stamps } from "@/features/partners/lib/deckMotion"

import "@/features/partners/components/partners-motion.css"

type PartnerDeckProps = {
  viewerId: string
  viewerName: string
  radiusKm: PartnerRadius
  /** „Hledat do 25 km“: the page puts the wider radius in the URL. */
  onWiden: (radius: PartnerRadius) => void
  /** After „Přidat“: the route refreshes what the friends feature shows. */
  onFriendsChanged?: () => Promise<unknown>
  /** After „Ukázat mě“: the route refreshes the profile, which another feature shows. */
  onVisibilityChanged?: () => Promise<unknown>
  /** A match, for the page's „Nové shody“. */
  onMatch?: (partner: Partner) => void
  /** At today's limit on Free: the HobbyHub Plus dialog's trigger, from the route. */
  plusUpsell?: ReactNode
  /** „Přidat“ over that limit: the route opens the same dialog, and closing it returns here. */
  onPlusOffer?: (opener: HTMLElement | null) => void
}

/**
 * The deck of Najdi parťáka. The buttons „Teď ne“ and „Přidat“ are the main controls;
 * the swipe and the arrow keys are shortcuts doing the same (WCAG 2.5.1, 2.5.7, 2.1.1). Each
 * action is sent at once and the card flies off without waiting; a failure brings it back with a
 * toast. Focus stays on the button pressed and a live region says what happened and who is next
 * (WCAG 4.1.3).
 */
export function PartnerDeck(props: PartnerDeckProps) {
  const headingId = useId()
  const nameId = useId()
  const showMe = useShowMe(props.onVisibilityChanged)
  const refs = useDeckRefs()
  const deck = usePartnerDeck(props, refs)
  const attachKeys = useDeckKeys(deck.onKeyDown)
  const { firstPage, current } = deck
  // the empty deck and the error are a sentence, not a card on its side
  const isOnGrid = deck.status === "cards" || deck.status === "loading"

  if (firstPage && firstPage.missing.length > 0) {
    return <PartnersSetup missing={firstPage.missing} />
  }
  if (firstPage?.hidden) {
    return (
      <PartnersHidden
        isPending={showMe.isPending}
        error={showMe.error?.message}
        onShow={() => showMe.mutate()}
      />
    )
  }

  return (
    <section
      aria-labelledby={headingId}
      ref={attachKeys}
      aria-roledescription="balíček karet"
      data-grid={isOnGrid || undefined}
      className={cn("flex w-full max-w-100 flex-col gap-4", isOnGrid && DECK_GRID)}
    >
      <h2
        id={headingId}
        className="sr-only"
      >
        Lidé z okolí
      </h2>
      <p
        role="status"
        className="sr-only"
      >
        {deck.message}
      </p>
      <DeckBody
        status={deck.status}
        onRetry={() => void deck.query.refetch()}
        emptyHeadingRef={refs.emptyHeadingRef}
        radiusKm={props.radiusKm}
        onWiden={props.onWiden}
      >
        <DeckCards
          cards={deck.queue.slice(0, 2)}
          nameId={nameId}
          topRef={refs.topRef}
          nextRef={refs.nextRef}
          stampsRef={refs.stampsRef}
          drag={deck.drag}
          leaving={deck.leaving}
          onLeft={deck.clearLeaving}
        />
      </DeckBody>
      {/* the row stays while loading and after the last card: „Vrátit předchozí“ can still bring one back */}
      {deck.status === "failed" ? null : (
        <DeckControls
          hasCard={Boolean(current)}
          isAccepting={current?.hasRequestedMe === true}
          canRequest={deck.canRequest}
          canOfferPlus={deck.canOfferPlus}
          canUndo={Boolean(deck.state.undoable)}
          left={deck.request.left}
          limit={firstPage?.limit}
          limitId={`${headingId}-limit`}
          plusUpsell={props.plusUpsell}
          skipButtonRef={refs.skipButtonRef}
          requestButtonRef={refs.requestButtonRef}
          onSkip={deck.sendSkip}
          onUndo={deck.undo}
          onRequest={deck.sendRequest}
        />
      )}
      {deck.request.match ? (
        <PartnerMatch
          partner={deck.request.match}
          viewerName={props.viewerName}
          onClose={deck.request.closeMatch}
          onRestoreFocus={deck.restoreFocusAfterMatch}
        />
      ) : null}
    </section>
  )
}

function useDeckRefs() {
  const emptyHeadingRef = useRef<HTMLHeadingElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLDivElement>(null)
  const stampsRef = useRef<Stamps>({ request: null, skip: null })
  const skipButtonRef = useRef<HTMLButtonElement>(null)
  const requestButtonRef = useRef<HTMLButtonElement>(null)
  return {
    emptyHeadingRef,
    topRef,
    nextRef,
    stampsRef,
    skipButtonRef,
    requestButtonRef,
  }
}
