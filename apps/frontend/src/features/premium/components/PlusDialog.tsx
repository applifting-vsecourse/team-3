import { useState, type ReactNode } from "react"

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
  /** After paying: the page refreshes what the plan changes (Najdi parťáka's limit). */
  onPaid?: () => void
  /** After paying, the way back to what was being done („Hledat dál“); it closes the dialog. */
  continueLabel?: string
}

/**
 * „HobbyHub Plus“ (Figma T-04, PO 7. 12.): where a paid feature is reached in the middle of
 * something — Najdi parťáka's daily limit, a members-only event — Plus opens here instead of
 * leading to /tarify, and is paid for here too, so the screen stays. Closing it starts over.
 */
export function PlusDialog({ viewerId, context, trigger, onPaid, continueLabel }: PlusDialogProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [step, setStep] = useState<PurchaseStep>(FIRST_STEP)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        setIsOpen(isNowOpen)
        if (!isNowOpen) setStep(FIRST_STEP)
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={PURCHASE_DIALOG_CLASS}>
        <PurchaseSteps
          viewerId={viewerId}
          step={step}
          // nothing comes before the offer here: out of the purchase is closing it
          onStepChange={(next) => {
            if (next) setStep(next)
            else setIsOpen(false)
          }}
          context={context}
          onPaid={onPaid}
          continueLabel={continueLabel}
          onContinue={() => {
            setIsOpen(false)
            setStep(FIRST_STEP)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
