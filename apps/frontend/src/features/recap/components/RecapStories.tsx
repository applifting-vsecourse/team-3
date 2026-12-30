import { useState, type KeyboardEvent, type ReactNode } from "react"
import { ChevronLeft, ChevronRight, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

import { TapHalves } from "./TapHalves"

type RecapStoriesProps<Id extends string> = {
  /** „Tvůj listopad v kostce“: the dialog's name. */
  title: string
  /** „Listopad 2026“, small above the card. */
  label: string
  cards: readonly Id[]
  /** `goTo` jumps to another card, e.g. from the persona to sharing. */
  renderCard: (card: Id, goTo: (card: Id) => void) => ReactNode
  onClose: () => void
}

/**
 * The cards as stories: over the whole screen on a phone, in a window on a desktop. A tap on the
 * right goes on, on the left back, so do the arrows on a keyboard and the two buttons on top;
 * nothing moves by itself, everyone reads at their own pace. After the last card it closes.
 */
export function RecapStories<Id extends string>({
  title,
  label,
  cards,
  renderCard,
  onClose,
}: RecapStoriesProps<Id>) {
  const [step, setStep] = useState(0)
  const current = cards[Math.min(step, cards.length - 1)]
  const isFirst = step === 0
  const isLast = step >= cards.length - 1
  const back = () => setStep((now) => Math.max(0, now - 1))
  const next = () => (isLast ? onClose() : setStep((now) => now + 1))
  const goTo = (card: Id) => setStep(Math.max(0, cards.indexOf(card)))

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // a dialog opened from a card (Plus) keeps its own keys, though React bubbles them here
    if (!event.currentTarget.contains(event.target as Node)) return
    if (event.key === "ArrowRight" && !isLast) next()
    if (event.key === "ArrowLeft") back()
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
        className="top-0 left-0 flex h-dvh max-h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-hero on-hero p-0 text-on-hero sm:max-w-none md:top-1/2 md:left-1/2 md:h-184 md:max-h-[calc(100dvh-3rem)] md:max-w-105 md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl"
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <div className="relative z-20 flex flex-col gap-1 px-4 pt-3">
          <div
            aria-hidden
            className="flex gap-1"
          >
            {cards.map((card, index) => (
              <span
                key={card}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  index <= step ? "bg-primary" : "bg-hero-pattern",
                )}
              />
            ))}
          </div>
          <div className="flex items-center">
            <p className="mr-auto text-sm font-semibold">
              {label}
              <span className="sr-only">{`, karta ${step + 1} z ${cards.length}`}</span>
            </p>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Předchozí karta"
              // not `disabled`: the focus would fall off it and the arrow keys with it
              aria-disabled={isFirst}
              className="aria-disabled:opacity-50"
              onClick={back}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Další karta"
              aria-disabled={isLast}
              className="aria-disabled:opacity-50"
              onClick={isLast ? undefined : next}
            >
              <ChevronRight />
            </Button>
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon-lg"
                aria-label="Zavřít"
              >
                <X />
              </Button>
            </DialogClose>
          </div>
        </div>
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
                onBack={back}
                onNext={next}
              />
              {current ? renderCard(current, goTo) : null}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
