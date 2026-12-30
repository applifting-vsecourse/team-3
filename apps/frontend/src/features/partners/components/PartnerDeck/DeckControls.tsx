import type { ReactNode, RefObject } from "react"
import { UserPlus, X } from "lucide-react"

import { Button } from "@/components/ui/button"

import type { RequestLimit } from "@/features/partners/api/partnersSchemas"
import { DailyLimitReached } from "@/features/partners/components/DailyLimitReached"
import { UndoButton } from "@/features/partners/components/PartnerDeck/UndoButton"
import { ACCEPTING_IS_FREE, requestsLeftLabel } from "@/features/partners/lib/partnerDeck"

/** aria-disabled, not disabled: a disabled button would drop the focus on it. */
const SOFT_DISABLED = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50"

type DeckControlsProps = {
  hasCard: boolean
  /** The top card's person asked first: „Přijmout“ in place of „Přidat“. */
  isAccepting: boolean
  canRequest: boolean
  /** At the limit „Přidat“ opens the HobbyHub Plus dialog, so it isn't a disabled button. */
  canOfferPlus: boolean
  canUndo: boolean
  /** Requests left today. */
  left: number
  limit: RequestLimit | undefined
  /** What „Přidat“ points at while the day's limit is used up. */
  limitId: string
  plusUpsell?: ReactNode
  skipButtonRef: RefObject<HTMLButtonElement | null>
  requestButtonRef: RefObject<HTMLButtonElement | null>
  onSkip: () => void
  onUndo: () => void
  onRequest: () => void
}

/**
 * „Teď ne“ · „Přidat“, the main controls, and under them what is left today and „Vrátit
 * předchozí“; the swipe and the keys are shortcuts. On a wide screen they lie over the card's
 * right side and stay there while the cards change. Below that the upright card is
 * taller than a low window, so the bar sticks to its bottom edge, on a phone over the navigation,
 * and a toast sits above it (`data-toast-clear`), never over „Přidat“, the button to try again
 * after „Žádost se nepodařilo odeslat“ (DESIGN.md › Toast).
 */
export function DeckControls({ skipButtonRef, requestButtonRef, ...props }: DeckControlsProps) {
  const isAtLimit = props.hasCard && !props.canRequest
  const doesOpenPlus = isAtLimit && props.canOfferPlus
  const note = props.isAccepting ? ACCEPTING_IS_FREE : requestsLeftLabel(props.left)
  return (
    <div
      data-toast-clear
      className="flex flex-col gap-2 bg-background max-lg:sticky max-lg:py-3 max-md:bottom-16 md:max-lg:bottom-0 lg:z-30 lg:col-start-2 lg:row-start-2 lg:bg-transparent lg:in-data-[grid]:px-8 lg:in-data-[grid]:pb-8"
    >
      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          ref={skipButtonRef}
          variant="outline"
          className={`min-h-12 ${SOFT_DISABLED}`}
          aria-disabled={!props.hasCard}
          onClick={props.onSkip}
        >
          <X aria-hidden /> Teď ne
        </Button>
        <Button
          type="button"
          ref={requestButtonRef}
          className={`min-h-12 ${SOFT_DISABLED}`}
          aria-disabled={!props.canRequest && !doesOpenPlus}
          aria-haspopup={doesOpenPlus ? "dialog" : undefined}
          aria-describedby={isAtLimit ? props.limitId : undefined}
          onClick={props.onRequest}
        >
          <UserPlus aria-hidden /> {props.isAccepting ? "Přijmout" : "Přidat"}
        </Button>
      </div>
      {isAtLimit ? (
        <DailyLimitReached
          id={props.limitId}
          plan={props.limit?.plan ?? "free"}
          perDay={props.limit?.perDay}
          upsell={props.plusUpsell}
        />
      ) : null}
      {/* one row of a fixed height, with „Vrátit předchozí“ or without: the buttons must not move
          under the pointer after the first „Teď ne“ */}
      <div className="flex min-h-11 items-center gap-3">
        {note && !isAtLimit ? (
          <p className="min-w-0 flex-1 text-caption text-muted-foreground">{note}</p>
        ) : null}
        {props.canUndo ? (
          <UndoButton
            onUndo={props.onUndo}
            skipButtonRef={skipButtonRef}
          />
        ) : null}
      </div>
      <p className="text-caption text-muted-foreground max-md:hidden">
        Šipkami ← → to jde i z klávesnice.
      </p>
    </div>
  )
}
