import { useState } from "react"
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
  DialogTrigger,
} from "@/components/ui/dialog"

type WithdrawRequestButtonProps = {
  isPending: boolean
  /** Resolves once done, and the dialog closes; rejects, and it stays open to try again. */
  onWithdraw: () => Promise<unknown>
}

/**
 * Withdrawing a request to join is confirmed, so a stray tap doesn't give the place in the queue
 * away. The dialog waits for the answer: it doesn't close on a request that may still fail.
 */
export function WithdrawRequestButton({ isPending, onWithdraw }: WithdrawRequestButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Dialog
      open={isOpen}
      isSending={isPending}
      onOpenChange={setIsOpen}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="lg"
          // a second confirmation while the first is on its way would only fail
          disabled={isPending}
        >
          Stáhnout žádost
        </Button>
      </DialogTrigger>
      <DialogContent shape="question">
        <DialogHeader>
          <DialogTitle>Stáhnout žádost o účast?</DialogTitle>
          <DialogDescription>Organizátor ji pak už nebude moct schválit.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button
              variant="outline"
              disabled={isPending}
            >
              Zpět
            </Button>
          </DialogClose>
          <Button
            disabled={isPending}
            onClick={async () => {
              try {
                await onWithdraw()
                setIsOpen(false)
              } catch {
                // the page's toast says why; the dialog stays to try again
              }
            }}
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Stáhnout žádost
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
