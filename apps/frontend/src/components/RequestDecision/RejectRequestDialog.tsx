import { useRef, type ReactNode, type RefObject } from "react"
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
import { useOpenerFocus } from "@/hooks/useOpenerFocus"

type RejectRequestDialogProps = {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  /** What the applicant will see afterwards; differs for an event and a group. */
  description: string
  confirmLabel?: string
  /** More to decide with it, under the description. */
  children?: ReactNode
  /** The rejection is on its way: the dialog can't be confirmed twice or closed. */
  isPending: boolean
  /**
   * Resolves once the rejection is saved, and the dialog closes; rejects when it
   * isn't (the page's toast says why), and the dialog stays open to try again.
   */
  onConfirm: () => Promise<unknown>
  /**
   * Where the focus goes back when the button that opened the dialog is gone — a rejected
   * request leaves the list, its row with it (review #318): the list, not <body>.
   */
  fallbackFocusRef: RefObject<HTMLElement | null>
}

/**
 * „Zamítnout žádost?“ (Figma D-03a, #185): rejecting can't be taken back, so it asks
 * first and says what the applicant will see. The same for the requests of an event
 * and of a group (#304); approving is one click in both.
 */
export function RejectRequestDialog({
  isOpen,
  onOpenChange,
  title = "Zamítnout žádost?",
  description,
  confirmLabel = "Zamítnout",
  children,
  isPending,
  onConfirm,
  fallbackFocusRef,
}: RejectRequestDialogProps) {
  const openerFocus = useOpenerFocus(fallbackFocusRef)
  const backRef = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      open={isOpen}
      isSending={isPending}
      onOpenChange={onOpenChange}
    >
      <DialogContent
        shape="question"
        {...openerFocus}
        // not on what stands first in `children`: a stray space would tick it
        onOpenAutoFocus={(event) => {
          openerFocus.onOpenAutoFocus()
          event.preventDefault()
          backRef.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <DialogClose asChild>
            <Button
              ref={backRef}
              variant="outline"
              disabled={isPending}
            >
              Zpět
            </Button>
          </DialogClose>
          <Button
            variant="destructive"
            // a second rejection while the first is on its way would only fail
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
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
