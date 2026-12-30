import { useState, type KeyboardEvent, type ReactNode } from "react"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"

import { StoriesHeader } from "./StoriesHeader"
import { TapHalves } from "./TapHalves"

type RecapStoriesProps<Id extends string> = {
  /** „Tvůj listopad v kostce“: the dialog's name. */
  title: string
  /** „Listopad 2026“, small above the card. */
  label: string
  cards: readonly Id[]
  /** `goTo` jumps to another card, e.g. from the persona to sharing. */
  renderCard: (card: Id, goTo: (card: Id) => void) => ReactNode
  /** The card to open on, e.g. after coming back from an event; else the first. */
  startCard?: string
  onCardChange?: (card: Id) => void
  onClose: () => void
}

/**
 * The cards as stories: over the whole screen on a phone, in a window on a desktop. A tap on the
 * right goes on, on the left back, so do the arrows on a keyboard and the two buttons on top;
 * nothing moves by itself, everyone reads at their own pace.
 */
export function RecapStories<Id extends string>({
  title,
  label,
  cards,
  renderCard,
  startCard,
  onCardChange,
  onClose,
}: RecapStoriesProps<Id>) {
  const [step, setStep] = useState(() =>
    Math.max(
      0,
      cards.findIndex((card) => card === startCard),
    ),
  )
  const current = cards[step]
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

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => (isOpen ? undefined : onClose())}
    >
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        onKeyDown={onKeyDown}
        className="top-0 left-0 flex h-dvh max-h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-hero on-hero bg-hero p-0 text-on-hero sm:max-w-none md:top-1/2 md:left-1/2 md:h-184 md:max-h-[calc(100dvh-3rem)] md:max-w-105 md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl"
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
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
          className="flex min-h-0 flex-1 flex-col"
        >
          {/* keyed: a long card scrolled down doesn't leave the next one scrolled too */}
          <div
            key={current}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            <div className="relative flex min-h-full flex-col">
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
