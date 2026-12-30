import { useQueryClient } from "@tanstack/react-query"

import { Button } from "@/components/ui/button"

import { PlusDialog } from "@/features/premium/components/plus/PlusDialog"
import type { PlusDialogContext } from "@/features/premium/lib/premiumCopy"
import { recapKeys } from "@/features/recap/api/recapQueryOptions"

/** „Zjistit víc o Plus“: Plus in a dialog over the recap; once paid, the recap opens up. */
export function RecapPlusButton({
  viewerId,
  context,
}: {
  viewerId: string
  context: PlusDialogContext
}) {
  const queryClient = useQueryClient()
  return (
    <PlusDialog
      viewerId={viewerId}
      context={context}
      trigger={
        <Button
          size="lg"
          className="h-11"
        >
          Zjistit víc o Plus
        </Button>
      }
      onPaid={() => void queryClient.invalidateQueries({ queryKey: recapKeys.all() })}
      continueLabel="Zpátky na přehled"
    />
  )
}
