import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"

import { PURCHASE_DIALOG_CLASS } from "@/features/premium/components/payment/purchaseDialogClass"

import { PromotionOffer } from "./PromotionOffer"
import { VisibilityTabs, type VisibilityTab } from "./VisibilityTabs"

type TopEventDialogProps = {
  eventId: string
  viewerId: string
  /** The offer says whom promoting reaches: „lidem …, které baví běh“. */
  activityName: string
  /** A promotion runs: the detail's row says until when, so nothing offers another one. */
  isRecommended?: boolean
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
 * missing, else the quiet „Zviditelnit akci“. One dialog with two tabs: „Promovat“ (shown to the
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
  isRecommended = false,
  isOpen,
  onOpenChange,
  onTopped,
  missingToMin = 0,
  initialTab,
}: TopEventDialogProps) {
  const defaultTab: VisibilityTab = initialTab ?? (missingToMin > 0 ? "promotion" : "topping")
  const isMissingPeople = missingToMin > 0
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
      {isMissingPeople && !isRecommended ? (
        <PromotionOffer
          viewerId={viewerId}
          missingToMin={missingToMin}
          activityName={activityName}
          action={
            <DialogTrigger asChild>
              <Button
                size="lg"
                className="h-11"
              >
                Promovat akci
              </Button>
            </DialogTrigger>
          }
        />
      ) : isMissingPeople ? null : (
        <DialogTrigger asChild>
          <Button
            variant="outline"
            size="lg"
            className="h-11 self-start"
          >
            Zviditelnit akci
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className={PURCHASE_DIALOG_CLASS}>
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
