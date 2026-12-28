import { useQuery } from "@tanstack/react-query"
import { TrendingUp } from "lucide-react"

import { PlusOffer } from "@/components/PlusOffer/PlusOffer"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"
import { peopleLabel } from "@/lib/occupancy"

import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import { PURCHASE_DIALOG_CLASS } from "@/features/premium/components/plus/PlusDialog"
import { promotionWhoSentence } from "@/features/premium/lib/premiumCopy"

import type { VisibilityTab } from "./VisibilityTabs"
import { VisibilityTabs } from "./VisibilityTabs"

type TopEventDialogProps = {
  eventId: string
  viewerId: string
  /** Topped already: the button says so and the dialog says until when. */
  isPromoted: boolean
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
 * „Zviditelnit akci“ (#69, #104, PO 29. 11.): only on the event's detail, only for its organizer
 * (the page decides). One button, one dialog with two tabs, so promoting never becomes a second
 * big call to action: „Promovat“ (shown to the people with the same interest near, #104) and
 * „Topovat“ (on top of the list, #69). An event missing people opens on „Promovat“. Topping: with a topping left „Použít 1 ze 3 topování? Akce
 * bude nahoře do …“ and Potvrdit / Zrušit; without one the way to Plus or to one topping, paid
 * for right here (PurchaseSteps, PO 7. 12.): while buying the tabs step aside, so switching
 * them can't drop a payment, and after it the tab it started from comes back. The kit's Dialog
 * keeps the focus inside and gives it back to the button.
 */
export function TopEventDialog({
  eventId,
  viewerId,
  isPromoted,
  isOpen,
  onOpenChange,
  onTopped,
  missingToMin = 0,
  initialTab,
}: TopEventDialogProps) {
  const defaultTab: VisibilityTab = initialTab ?? (missingToMin > 0 ? "promotion" : "topping")
  // N26: people missing and nothing bought yet — the button is an offer card in the panel, with
  // what the promotion (the dialog's first tab then) does
  const isOffer = missingToMin > 0 && !isPromoted
  const plans = useQuery({ ...plansQueryOptions(), enabled: isOffer })
  const trigger = (
    <DialogTrigger asChild>
      <Button
        variant={isOffer ? "default" : "outline"}
        size="lg"
        className={isOffer ? "h-11" : "self-start"}
      >
        <TrendingUp aria-hidden />
        {isPromoted ? "Zviditelnit akci · Topováno" : "Zviditelnit akci"}
      </Button>
    </DialogTrigger>
  )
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
      {isOffer ? (
        <PlusOffer
          icon={TrendingUp}
          title={`Chybí ${peopleLabel(missingToMin)} do minima`}
          actions={trigger}
        >
          {plans.data ? `${promotionWhoSentence(plans.data.promotionRadiusKm)}.` : null}
        </PlusOffer>
      ) : (
        trigger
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
