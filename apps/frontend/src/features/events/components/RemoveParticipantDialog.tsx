import { useRef, type RefObject } from "react"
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

type RemoveParticipantDialogProps = {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  /** Who is being removed. */
  name: string
  /** The removal is on its way: the dialog can't be confirmed twice or closed. */
  isPending: boolean
  /** Resolves once saved, and the dialog closes; rejects when it isn't, and it stays open. */
  onConfirm: () => Promise<unknown>
  /** Where the focus goes back when the opening button is gone with its row. */
  fallbackFocusRef: RefObject<HTMLElement | null>
}

/** „Odebrat z akce?“ (#60): removing can't be taken back, so it asks first. */
export function RemoveParticipantDialog({
  isOpen,
  onOpenChange,
  name,
  isPending,
  onConfirm,
  fallbackFocusRef,
}: RemoveParticipantDialogProps) {
  // the button that opened it, to tell on closing whether it is still there
  const opener = useRef<Element | null>(null)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        // while the removal is on its way, Esc, a click outside and the ✕ wait for
        // the answer: closing would hide whether it went through (review #262)
        if (!isNowOpen && isPending) return
        onOpenChange(isNowOpen)
      }}
    >
      <DialogContent
        onOpenAutoFocus={() => {
          opener.current = document.activeElement
        }}
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) return
          event.preventDefault()
          fallbackFocusRef.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>Odebrat z akce?</DialogTitle>
          <DialogDescription>
            {name} přijde o místo na akci a to se uvolní pro někoho dalšího. Dostane upozornění a na
            tuhle akci už se přihlásit nepůjde.
          </DialogDescription>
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
            variant="destructive"
            // a second removal while the first is on its way would only fail
            disabled={isPending}
            onClick={async () => {
              try {
                await onConfirm()
                onOpenChange(false)
              } catch {
                // the page's toast says why; the dialog stays to try again
              }
            }}
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Odebrat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
