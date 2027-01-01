import { useQueryClient } from "@tanstack/react-query"

import { Button } from "@/components/ui/button"

import { PlusDialog } from "@/features/premium/components/plus/PlusDialog"
import { formatPrice, type PlusDialogContext } from "@/features/premium/lib/premiumCopy"
import { recapKeys } from "@/features/recap/api/recapQueryOptions"

/**
 * „Pořídit Plus za …“ on the last benefit card: Plus in a dialog over the recap. The price is
 * the plans' own; until they are read the button names none. Once paid the card is gone.
 */
export function RecapPlusButton({
  viewerId,
  context,
  monthPrice,
}: {
  viewerId: string
  context: PlusDialogContext
  /** A month of Plus in crowns, from the plans. */
  monthPrice: number | undefined
}) {
  const queryClient = useQueryClient()
  return (
    <div className="flex flex-col gap-3">
      <PlusDialog
        viewerId={viewerId}
        context={context}
        trigger={
          <Button
            size="lg"
            className="h-12 text-base"
          >
            {monthPrice === undefined
              ? "Pořídit Plus"
              : `Pořídit Plus za ${formatPrice(monthPrice)}`}
          </Button>
        }
        onPaid={() => void queryClient.invalidateQueries({ queryKey: recapKeys.all() })}
        continueLabel="Zpátky na přehled"
      />
      <p className="text-sm">Cena za měsíc. Tarif Plus se sám neobnoví.</p>
    </div>
  )
}
