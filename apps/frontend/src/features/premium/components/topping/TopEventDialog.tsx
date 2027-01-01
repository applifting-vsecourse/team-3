import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"

import { PURCHASE_DIALOG_CLASS } from "@/features/premium/components/payment/purchaseDialogClass"

import { PromotionOffer } from "./PromotionOffer"
import { VisibilityTabs, type VisibilityTab } from "./VisibilityTabs"

// A slower refresh replaces a button the dialog has already focused. Wait for its
// replacement to mount, leaving anyone who has moved on alone.
function followFocusedTrigger(button: HTMLButtonElement | null) {
  if (!button) return
  return () => {
    if (document.activeElement !== button) return
    queueMicrotask(() => {
      if (!button.isConnected && document.activeElement === document.body) {
        document.getElementById(button.id)?.focus()
      }
    })
  }
}

type TopEventDialogProps = {
  eventId: string
  viewerId: string
  /** The offer says whom promoting reaches: „lidem …, které baví běh“. */
  activityName: string
  /** The page keeps the offer in place until the dialog closes. */
  hasPromotionOffer?: boolean
  /** Open: by the button, or by the link `?topovat=1` (the organizer's e-mail, #405). */
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** After a topping or a promotion, done or refused: the page refreshes the event and the lists. */
  onTopped?: () => void
  /**
   * People missing to the minimum (#104, US-15 „akce, které chybí lidé“): the dialog opens on
   * the promotion then, it brings the people who fit.
   */
  missingToMin?: number
  /** The tab asked for by the link (the e-mail's `?propagovat=1`, #104). */
  initialTab?: VisibilityTab
}

/**
 * Topping and promoting (#69, #104, PO 29. 11.): only on the event's detail, only for its
 * organizer (the page decides). One button: „Promovat akci“ in an offer card while people are
 * missing even after waiting requests and none runs, else the quiet „Zviditelnit akci“.
 * One dialog with two tabs: „Promovat“ (shown to the
 * people with the same interest near) and „Topovat“ (on top of the list). An event missing people
 * opens on „Promovat“. Topping: with a topping left „Použít 1 ze 3 topování? Akce bude nahoře do
 * …“ and Potvrdit / Zrušit; without one the way to Plus or to one topping, paid
 * for right here (PurchaseSteps, PO 7. 12.): while buying the tabs step aside, so switching
 * them can't drop a payment, and after it the tab it started from comes back. The kit's Dialog
 * keeps the focus inside and gives it back to the button.
 */
export function TopEventDialog({
  eventId,
  viewerId,
  activityName,
  isOpen,
  onOpenChange,
  onTopped,
  missingToMin = 0,
  hasPromotionOffer = missingToMin > 0,
  initialTab,
}: TopEventDialogProps) {
  const defaultTab: VisibilityTab = initialTab ?? (missingToMin > 0 ? "promotion" : "topping")
  const triggerId = `event-visibility-${eventId}`
  const tabs: { value: VisibilityTab; label: string }[] =
    defaultTab === "promotion"
      ? [
          { value: "promotion", label: "Promovat" },
          { value: "topping", label: "Topovat" },
        ]
      : [
          { value: "topping", label: "Topovat" },
          { value: "promotion", label: "Promovat" },
        ]
  return (
    <Dialog
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      {hasPromotionOffer ? (
        <PromotionOffer
          viewerId={viewerId}
          missingToMin={missingToMin}
          activityName={activityName}
          action={
            <DialogTrigger asChild>
              <Button
                id={triggerId}
                ref={followFocusedTrigger}
                size="lg"
                className="h-11"
              >
                Promovat akci
              </Button>
            </DialogTrigger>
          }
        />
      ) : (
        <DialogTrigger asChild>
          <Button
            id={triggerId}
            ref={followFocusedTrigger}
            variant="outline"
            size="lg"
            className="h-11 self-start"
          >
            Zviditelnit akci
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        className={PURCHASE_DIALOG_CLASS}
        onCloseAutoFocus={(event) => {
          // A fast refresh replaces the entire dialog, including the kit's trigger ref.
          const trigger = document.getElementById(triggerId)
          if (trigger) {
            event.preventDefault()
            trigger.focus()
          }
        }}
      >
        {isOpen ? (
          <VisibilityTabs
            eventId={eventId}
            viewerId={viewerId}
            defaultTab={defaultTab}
            tabs={tabs}
            missingToMin={missingToMin}
            onTopped={onTopped}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
