import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Send } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import { toppingDaysLabel } from "@/features/premium/lib/premiumCopy"
import { topButtonLabel, toppingsAvailableSentence } from "@/features/premium/lib/starterCopy"

/**
 * Right after „Zveřejnit akci“ (N26, Figma Po zveřejnění akce; it used to be a toast): the new
 * event's detail opens with this dark dialog — „Akce je venku“, send the link to the people, and
 * for more people from around, topping. `share` is the page's share button; `onTop` (only where
 * topping is allowed, as `EventTopping`) opens the topping dialog. Without it, only sharing. Who
 * has toppings left (from Plus, free or bought) sees how many, and no price.
 */
export function PublishedDialog({
  isOpen,
  onClose,
  share,
  onTop,
  viewerId,
}: {
  viewerId: string
  isOpen: boolean
  onClose: () => void
  share: ReactNode
  onTop?: () => void
}) {
  const plans = useQuery({ ...plansQueryOptions(), enabled: isOpen && onTop !== undefined })
  const status = useQuery({
    ...premiumStatusQueryOptions(viewerId),
    enabled: isOpen && onTop !== undefined,
  })
  const topping =
    onTop && plans.data && status.data
      ? {
          days: plans.data.toppingDays,
          price: plans.data.prices.topping,
          balance: status.data.toppings,
        }
      : null
  const available =
    topping && topping.balance.total > 0 ? ` ${toppingsAvailableSentence(topping.balance)}` : ""
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen) onClose()
      }}
    >
      <DialogContent
        shape="question"
        showCloseButton
        className="border-hero on-hero bg-hero text-on-hero"
      >
        <DialogHeader className="flex-row items-start gap-3">
          <Send
            aria-hidden
            className="mt-0.5 size-5 shrink-0"
          />
          <div className="flex flex-col gap-1">
            <DialogTitle>Akce je venku</DialogTitle>
            <DialogDescription className="text-sm text-on-hero-muted">
              {topping
                ? `Pošli odkaz partě. Chceš víc lidí z okolí? Topovaná bude až ${toppingDaysLabel(topping.days)} mezi prvními ve své lokalitě.${available}`
                : "Pošli odkaz partě. Akci najdeš v Moje akce › Pořádám."}
            </DialogDescription>
          </div>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2 pl-8">
          {share}
          {topping && onTop ? (
            <Button
              variant="ghost"
              size="lg"
              className="h-11"
              onClick={onTop}
            >
              {topButtonLabel(topping.balance, topping.price)}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
