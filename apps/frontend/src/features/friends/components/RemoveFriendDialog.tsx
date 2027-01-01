import type { RefObject } from "react"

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

/** „Odebrat z přátel?“ (Figma B-07h), so a stray tap doesn't drop a friend. */
export function RemoveFriendDialog({
  name,
  isOpen,
  onOpenChange,
  isPending,
  returnFocusTo,
  onConfirm,
}: {
  name: string
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  isPending: boolean
  returnFocusTo: RefObject<HTMLButtonElement | null>
  onConfirm: () => void
}) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={onOpenChange}
    >
      <DialogContent
        shape="question"
        // the dialog opens from the menu, whose item is gone by then: back to the icon on
        // close, not to <body>, so a keyboard or screen reader user keeps their place
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocusTo.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>Odebrat z přátel?</DialogTitle>
          <DialogDescription>
            Přestanete vidět, kam chodíte. {name} se o tom nedozví a přidat se můžete znovu.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={isPending}
            onClick={() => {
              onConfirm()
              onOpenChange(false)
            }}
          >
            Odebrat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
