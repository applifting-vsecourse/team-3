import type { ReactNode, RefObject } from "react"
import { Undo2, UserPlus, X } from "lucide-react"

import { Button } from "@/components/ui/button"

import type { RequestLimit } from "@/features/partners/api/partnersSchemas"
import { DailyLimitReached } from "@/features/partners/components/DailyLimitReached"
import { requestsLeftLabel } from "@/features/partners/lib/partnerDeck"

/** aria-disabled, not disabled: a disabled button would drop the focus on it. */
const SOFT_DISABLED = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50"

type DeckControlsProps = {
  hasCard: boolean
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
 * „Teď ne“ · „Vrátit“ · „Přidat“, the main controls; the swipe and the keys are shortcuts. On a
 * phone a toast sits above this bar (`data-toast-clear`), never over „Přidat“, the button to try
 * again after „Žádost se nepodařilo odeslat“ (DESIGN.md › Toast).
 */
export function DeckControls({ skipButtonRef, requestButtonRef, ...props }: DeckControlsProps) {
  const isAtLimit = props.hasCard && !props.canRequest
  const doesOpenPlus = isAtLimit && props.canOfferPlus
  const leftLabel = requestsLeftLabel(props.left)
  return (
    <div
      data-toast-clear
      className="flex flex-col gap-2 bg-background max-md:sticky max-md:bottom-16 max-md:py-3"
    >
      <div className="grid grid-cols-[1fr_auto_1fr] gap-3">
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
          variant="ghost"
          size="icon"
          aria-label="Vrátit poslední přeskočení"
          aria-disabled={!props.canUndo}
          className={`size-12 ${SOFT_DISABLED}`}
          onClick={props.onUndo}
        >
          <Undo2 aria-hidden />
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
          <UserPlus aria-hidden /> Přidat
        </Button>
      </div>
      {isAtLimit ? (
        <DailyLimitReached
          id={props.limitId}
          plan={props.limit?.plan ?? "free"}
          perDay={props.limit?.perDay}
          upsell={props.plusUpsell}
        />
      ) : leftLabel ? (
        <p className="text-caption text-muted-foreground">{leftLabel}</p>
      ) : null}
      <p className="text-caption text-muted-foreground max-md:hidden">
        Šipkami ← → to jde i z klávesnice.
      </p>
    </div>
  )
}
