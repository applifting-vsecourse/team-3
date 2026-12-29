import { useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"

import type { PlusDialogContext } from "@/features/premium/lib/premiumCopy"

import { PurchaseSteps, type PurchaseStep } from "./PurchaseSteps"

const FIRST_STEP: PurchaseStep = { kind: "offer", product: "plus" }

/** The dialog's own size: the offer is long, a phone scrolls inside it, never the page. */
export const PURCHASE_DIALOG_CLASS =
  "max-h-[calc(100dvh-2rem)] overflow-y-auto border-card-border bg-card"

type PlusDialogProps = {
  viewerId: string
  /** Where it opens from: the first sentence says what Plus gives for it. */
  context: PlusDialogContext
  /** The control that opens it (a link-looking button where „Zobrazit tarify“ was). */
  trigger: ReactNode
  /** Opened by the page too, not only by its trigger (Najdi parťáka: „Přidat“ over the limit). */
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
  /**
   * The feature is unlocked (Plus just bought): the trigger goes, the dialog stays mounted, so an
   * open „Zaplaceno“ isn't torn away by the page changing under it.
   */
  isTriggerHidden?: boolean
  /**
   * Once a paid dialog closes: the page refreshes what the plan changes (Najdi parťáka's limit).
   * Not at the payment itself — the refresh would remove the dialog's own trigger, and with it
   * „Zaplaceno“, before it is read.
   */
  onPaid?: () => void
  /** After paying, the way back to what was being done („Hledat dál“); it closes the dialog. */
  continueLabel?: string
}

/**
 * „HobbyHub Plus“ (Figma T-04, PO 7. 12.): where a paid feature is reached in the middle of
 * something — Najdi parťáka's daily limit, a members-only event — Plus opens here instead of
 * leading to /tarify, and is paid for here too, so the screen stays. Closing it starts over; a
 * payment that finishes after the dialog closed refreshes the page at once and leaves no
 * „Zaplaceno“ waiting for the next opening.
 */
export function PlusDialog({
  viewerId,
  context,
  trigger,
  isOpen: isOpenFromPage,
  onOpenChange,
  isTriggerHidden = false,
  onPaid,
  continueLabel,
}: PlusDialogProps) {
  const [isOpenHere, setIsOpenHere] = useState(false)
  const isOpen = isOpenFromPage ?? isOpenHere
  const [step, setStep] = useState<PurchaseStep>(FIRST_STEP)
  // read by a payment finishing later, whose callback holds the render it started in
  const isOpenNow = useRef(false)
  useLayoutEffect(() => {
    isOpenNow.current = isOpen
  }, [isOpen])
  const setIsOpen = (isNowOpen: boolean) => {
    setIsOpenHere(isNowOpen)
    onOpenChange?.(isNowOpen)
  }
  const close = () => {
    setIsOpen(false)
    if (step.kind === "paid") onPaid?.()
    setStep(FIRST_STEP)
  }
  const changeStep = (next: PurchaseStep | null) => {
    // nothing comes before the offer here: out of the purchase is closing it
    if (!next) return close()
    // paid after the dialog was closed: the page refreshes now, the next opening is the offer
    if (next.kind === "paid" && !isOpenNow.current) return onPaid?.()
    setStep(next)
  }
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => (isNowOpen ? setIsOpen(true) : close())}
    >
      {isTriggerHidden ? null : <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className={PURCHASE_DIALOG_CLASS}>
        <PurchaseSteps
          viewerId={viewerId}
          step={step}
          onStepChange={changeStep}
          context={context}
          continueLabel={continueLabel}
          onContinue={close}
        />
      </DialogContent>
    </Dialog>
  )
}
