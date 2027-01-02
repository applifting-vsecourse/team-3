import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { useQueryClient } from "@tanstack/react-query"

import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"

import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import {
  PurchaseSteps,
  type PurchaseStep,
} from "@/features/premium/components/payment/PurchaseSteps"
import { pendingPaymentsQueryOptions } from "@/features/premium/hooks/useCheckout"
import type { PlusDialogContext } from "@/features/premium/lib/premiumCopy"

const RETURN_WINDOW_MS = 30 * 60 * 1000
const FIRST_STEP: PurchaseStep = { kind: "offer", product: "plus" }

type PlusDialogProps = {
  viewerId: string
  /** Where it opens from: the first sentence says what Plus gives for it. */
  context: PlusDialogContext
  /** The control that opens it (a link-looking button where „Zobrazit tarify“ was). */
  trigger: ReactNode
  /**
   * The page's own control that opened it, not the trigger (Najdi parťáka: „Přidat“ over the
   * limit): the dialog is open while there is one, and closing it gives the focus back to it.
   */
  opener?: HTMLElement | null
  onClose?: () => void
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
  /** Opened over a form: „Všechny tarify“ then opens beside it, so what is typed stays. */
  isOverForm?: boolean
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
  opener = null,
  onClose,
  isTriggerHidden = false,
  onPaid,
  continueLabel,
  isOverForm = context === "membersOnly",
}: PlusDialogProps) {
  const [isOpenHere, setIsOpenHere] = useState(false)
  const isOpen = isOpenHere || opener !== null
  const queryClient = useQueryClient()
  // The group form stays mounted even if its offer closes before the payment tab does.
  const pendingTab = useRef<{ viewerId: string; until: number } | null>(null)
  useEffect(() => {
    if (isTriggerHidden || pendingTab.current?.viewerId !== viewerId) pendingTab.current = null
    if (!isOverForm || isTriggerHidden) return
    const refresh = () => void queryClient.invalidateQueries({ queryKey: premiumKeys.all() })
    const onFocus = () => {
      if (!pendingTab.current || Date.now() >= pendingTab.current.until) {
        if (isOpen) refresh()
        return
      }
      // The other tab may have closed before „Zaplaceno“ or already confirmed the payment.
      // An early visit to this tab must not prevent a later return from unlocking the form.
      void queryClient
        .fetchQuery({ ...pendingPaymentsQueryOptions(viewerId), staleTime: 0 })
        .then(refresh, refresh)
    }
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
  }, [isOverForm, isOpen, isTriggerHidden, queryClient, viewerId])
  const [step, setStep] = useState<PurchaseStep>(FIRST_STEP)
  // read by a payment finishing later, whose callback holds the render it started in
  const isOpenNow = useRef(false)
  const [hasOpened, setHasOpened] = useState(false)
  const paidNote = useRef<HTMLSpanElement>(null)
  // outlives `opener`: the focus moves only after the closing animation
  const returnFocusTo = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    isOpenNow.current = isOpen
    if (opener) returnFocusTo.current = opener
  }, [isOpen, opener])
  const openFromTrigger = () => {
    returnFocusTo.current = null
    setHasOpened(true)
    setIsOpenHere(true)
  }
  const close = () => {
    setIsOpenHere(false)
    onClose?.()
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
      onOpenChange={(isNowOpen) => (isNowOpen ? openFromTrigger() : close())}
    >
      {isTriggerHidden ? null : <DialogTrigger asChild>{trigger}</DialogTrigger>}
      {isTriggerHidden && hasOpened ? (
        <span
          ref={paidNote}
          tabIndex={-1}
          className="sr-only"
        >
          {isOverForm ? "Zpět k akci" : "Máš Plus"}
        </span>
      ) : null}
      <DialogContent
        shape="panel"
        onCloseAutoFocus={(event) => {
          // The opener can be the deck button. After a form unlocks the trigger is gone.
          const target = paidNote.current ?? returnFocusTo.current
          if (!target?.isConnected) return
          event.preventDefault()
          target.focus({ preventScroll: true })
        }}
      >
        <PurchaseSteps
          viewerId={viewerId}
          step={step}
          onStepChange={changeStep}
          context={context}
          onBuyInNewTab={() => {
            pendingTab.current = { viewerId, until: Date.now() + RETURN_WINDOW_MS }
          }}
          continueLabel={continueLabel}
          onContinue={close}
          isPlansInNewTab={isOverForm}
        />
      </DialogContent>
    </Dialog>
  )
}
