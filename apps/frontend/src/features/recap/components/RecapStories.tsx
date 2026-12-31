import { useState, type KeyboardEvent, type ReactNode } from "react"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

import { useSwipe } from "@/features/recap/hooks/useSwipe"
import type { RecapGround, RecapScene } from "@/features/recap/lib/recapScene"

import { RecapBackdrop } from "./RecapBackdrop"
import { StoriesHeader } from "./StoriesHeader"
import { TapHalves } from "./TapHalves"

/** On the dialog itself: `on-hero` switches the buttons and the ring, so it can't stay around a light card. */
const GROUNDS: Record<RecapGround, string> = {
  dark: "border-hero on-hero bg-hero text-on-hero",
  // on the lighter shade the hover goes darker
  calm: "border-hero-pattern on-hero bg-hero-pattern text-on-hero [--accent:var(--hero)]",
  lime: "border-primary bg-primary text-primary-foreground",
  light: "border-background bg-background text-foreground",
  soft: "border-secondary bg-secondary text-secondary-foreground",
}

type RecapStoriesProps<Id extends string> = {
  /** „Tvůj listopad v kostce“: the dialog's name. */
  title: string
  /** „Listopad 2026“, small above the card. */
  label: string
  cards: readonly Id[]
  /** `goTo` jumps to another card, e.g. from the persona to sharing. */
  renderCard: (card: Id, goTo: (card: Id) => void) => ReactNode
  /** What the card stands on; `before` is the one shown before it. */
  sceneOf: (card: Id, before: Id | undefined) => RecapScene
  /** The card to open on, e.g. after coming back from an event; else the first. */
  startCard?: string
  onCardChange?: (card: Id) => void
  onClose: () => void
}

/**
 * The cards as stories: over the whole screen on a phone, in a window on a desktop. A tap on the
 * right goes on, on the left back, so do a swipe, the arrows on a keyboard and the two buttons
 * on top; nothing moves by itself, everyone reads at their own pace.
 */
export function RecapStories<Id extends string>({
  title,
  label,
  cards,
  renderCard,
  sceneOf,
  startCard,
  onCardChange,
  onClose,
}: RecapStoriesProps<Id>) {
  const [chosen, setStep] = useState(() =>
    Math.max(
      0,
      cards.findIndex((card) => card === startCard),
    ),
  )
  // with Plus just paid for its card is gone from under the finger
  const step = Math.min(chosen, cards.length - 1)
  const current = cards[step]
  const scene: RecapScene = current ? sceneOf(current, cards[step - 1]) : { ground: "dark" }
  // the ends hold: a tap beside „Sdílet“ on the last card mustn't throw one out
  const moveTo = (index: number) => {
    const card = cards[index]
    if (card === undefined) return
    setStep(index)
    onCardChange?.(card)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // a dialog opened from a card (Plus) keeps its own keys, though React bubbles them here
    if (!event.currentTarget.contains(event.target as Node)) return
    if (event.key === "ArrowRight") moveTo(step + 1)
    if (event.key === "ArrowLeft") moveTo(step - 1)
  }
  const swipe = useSwipe((direction) => moveTo(step + direction))

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => (isOpen ? undefined : onClose())}
    >
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        onKeyDown={onKeyDown}
        // on the window, not on its first button: a ring there after a click looks like an error
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          ;(event.currentTarget as HTMLElement | null)?.focus()
        }}
        className={cn(
          "top-0 left-0 flex h-dvh max-h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 outline-none sm:max-w-none md:top-1/2 md:left-1/2 md:h-184 md:max-h-[calc(100dvh-3rem)] md:max-w-105 md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl low-wide:md:max-w-3xl",
          GROUNDS[scene.ground],
        )}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {scene.photo ? (
          <RecapBackdrop
            key={current}
            activity={scene.photo}
          />
        ) : null}
        <StoriesHeader
          label={label}
          step={step}
          count={cards.length}
          onBack={() => moveTo(step - 1)}
          onNext={() => moveTo(step + 1)}
        />
        {/* stays while its card changes, so a screen reader hears the new one */}
        <div
          aria-live="polite"
          {...swipe}
          className="relative flex min-h-0 flex-1 touch-pan-y touch-pinch-zoom flex-col"
        >
          {/* keyed: a long card scrolled down doesn't leave the next one scrolled too */}
          <div
            key={current}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {/* clipped: a card sliding in from below would flash a scrollbar on a desktop */}
            <div className="relative flex min-h-full flex-col overflow-clip">
              <TapHalves
                onBack={() => moveTo(step - 1)}
                onNext={() => moveTo(step + 1)}
              />
              {current ? renderCard(current, (card) => moveTo(cards.indexOf(card))) : null}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
