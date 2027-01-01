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
import { requestCountLabel } from "@/lib/requestCount"

type MakePublicDialogProps = {
  /**
   * The requests waiting in the closed group; null when they couldn't be counted (QA-A318). The
   * dialog is open while there is a save to confirm.
   */
  requestCount: number | null
  isOpen: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * A closed group made public lets every waiting request in (only joining is approved there),
 * which can't be undone: said before the save, not found out after it (QA-A094, DESIGN.md ›
 * an irreversible change is confirmed first).
 */
export function MakePublicDialog({
  requestCount,
  isOpen,
  onConfirm,
  onCancel,
}: MakePublicDialogProps) {
  const requests = requestCount === null ? "Čekající žádosti" : requestCountLabel(requestCount)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen) onCancel()
      }}
    >
      <DialogContent shape="question">
        <DialogHeader>
          <DialogTitle>Schválit čekající žádosti?</DialogTitle>
          <DialogDescription>
            Ve veřejné skupině se přidá kdokoli. {requests} o členství se tím schválí, každý dostane
            upozornění. Koho chceš zamítnout, zamítni před uložením v Žádostech.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button
              type="button"
              variant="outline"
            >
              Zpět
            </Button>
          </DialogClose>
          <Button
            type="button"
            onClick={onConfirm}
          >
            Uložit a schválit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
