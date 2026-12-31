import { useState, type ReactNode } from "react"

import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { Dialog } from "@/components/ui/dialog"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { useLastField } from "@/hooks/useLastField"

type FormDialogProps = {
  isOpen: boolean
  /** Called with false only once the window may really close. */
  onOpenChange: (isOpen: boolean) => void
  /** Something is typed in (`form.formState.isDirty`): closing asks first. */
  hasUnsavedText: boolean
  /** On its way to the server: closing would hide whether it went through (review #262). */
  isSending: boolean
  children: ReactNode
}

/**
 * A window with a form (DESIGN.md › Windows). A tap beside it, a pull or a tap on the bottom
 * navigation closes a window easily, so with something typed in every way out asks „Odejít bez
 * uložení?“ first, and while it is being sent it doesn't close at all.
 */
export function FormDialog({
  isOpen,
  onOpenChange,
  hasUnsavedText,
  isSending,
  children,
}: FormDialogProps) {
  const [isClosing, setIsClosing] = useState(false)
  const isGuarded = isOpen && hasUnsavedText && !isSending
  // a tap on the bottom navigation both closes the window and leaves the page: one question for both
  const page = useConfirmLeave(isGuarded)
  const isAsking = isGuarded && (isClosing || page.isAsking)
  const lastFieldRef = useLastField(isOpen && !isAsking)

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(isNowOpen) => {
          if (isNowOpen) return onOpenChange(true)
          if (isSending) return
          if (isGuarded) return setIsClosing(true)
          onOpenChange(false)
        }}
      >
        {children}
      </Dialog>
      <ConfirmLeaveDialog
        guard={{
          isAsking,
          stay: () => {
            setIsClosing(false)
            page.stay()
          },
          leave: () => {
            setIsClosing(false)
            // the window goes too, and gives the focus back to what opened it
            lastFieldRef.current = null
            onOpenChange(false)
            page.leave()
          },
        }}
        description="Co máš rozepsané, se ztratí."
        returnFocusRef={lastFieldRef}
      />
    </>
  )
}
