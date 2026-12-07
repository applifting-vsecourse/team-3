import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { ConfirmLeave } from "@/hooks/useConfirmLeave"

type ConfirmLeaveDialogProps = {
  guard: ConfirmLeave
  /** What is lost, e.g. „Neuložená hodnocení se ztratí.“ */
  description: string
}

/**
 * The question of `useConfirmLeave` (#332). „Zůstat“ comes first and has the focus, so Enter or
 * a stray tap keeps the changes; Esc, the cross and the overlay stay too. „Odejít“ throws the
 * changes away, so it is the destructive button (DESIGN.md › Colour), as in „Zrušit akci?“.
 */
export function ConfirmLeaveDialog({ guard, description }: ConfirmLeaveDialogProps) {
  return (
    <Dialog
      open={guard.isAsking}
      onOpenChange={(isOpen) => {
        if (!isOpen) guard.stay()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Odejít bez uložení?</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={guard.stay}
          >
            Zůstat
          </Button>
          <Button
            variant="destructive"
            onClick={guard.leave}
          >
            Odejít
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
