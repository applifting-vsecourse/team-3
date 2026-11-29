import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type TransferAdminDialogProps = {
  /** Who takes the group over; null closes the dialog. */
  memberName: string | null
  onOpenChange: (open: boolean) => void
  /** The hand-over is on its way: no second confirmation, no closing. */
  isPending: boolean
  onConfirm: () => void
}

/**
 * „Předat správcovství?“ (#466): handing the group over can't be taken back by the giver
 * (only the new admin can hand it back), so it asks first and says what follows.
 */
export function TransferAdminDialog({
  memberName,
  onOpenChange,
  isPending,
  onConfirm,
}: TransferAdminDialogProps) {
  return (
    <Dialog
      open={memberName !== null}
      onOpenChange={(isOpen) => {
        // closing while it's on its way would hide whether it went through (review #262)
        if (!isOpen && isPending) return
        onOpenChange(isOpen)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Předat správcovství?</DialogTitle>
          <DialogDescription>
            {`${memberName ?? ""} bude správce skupiny a ty běžný člen. Skupina zůstane a nadcházející akce skupiny, které pořádáš, přejdou na nového správce. Pak můžeš skupinu opustit. Vrátit to může jen nový správce.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button
              variant="outline"
              disabled={isPending}
            >
              Ponechat
            </Button>
          </DialogClose>
          <Button
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? <Loader2 className="animate-spin" /> : null}
            Předat správcovství
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
