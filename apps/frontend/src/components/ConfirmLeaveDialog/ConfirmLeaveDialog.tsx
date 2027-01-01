import type { RefObject } from "react"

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
  /** Gets the focus after „Zůstat“, where the browser would have lost it. */
  returnFocusRef?: RefObject<HTMLElement | null>
}

/**
 * The question of `useConfirmLeave` (#332). „Zůstat“ comes first and has the focus, so Enter or
 * a stray tap keeps the changes; Esc and a tap beside it stay too. „Odejít“ throws the
 * changes away, so it is the destructive button (DESIGN.md › Colour), as in „Zrušit akci?“.
 */
export function ConfirmLeaveDialog({
  guard,
  description,
  returnFocusRef,
}: ConfirmLeaveDialogProps) {
  return (
    <Dialog
      open={guard.isAsking}
      onOpenChange={(isOpen) => {
        if (!isOpen) guard.stay()
      }}
    >
      <DialogContent
        shape="question"
        onCloseAutoFocus={(event) => {
          const field = returnFocusRef?.current
          if (!field?.isConnected) return
          event.preventDefault()
          field.focus()
        }}
      >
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
