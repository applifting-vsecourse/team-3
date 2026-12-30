import { useRef, useState } from "react"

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
import { focusInvalidField } from "@/hooks/useRevealFormErrors"

type ConfirmLeaveDialogProps = {
  guard: ConfirmLeave
  /** What is lost, e.g. „Neuložená hodnocení se ztratí.“ */
  description: string
  /**
   * Offers „Uložit a odejít“ too. Resolves to whether it saved: when not, the user stays with the
   * form, which says why.
   */
  onSave?: () => Promise<boolean>
}

/**
 * The question of `useConfirmLeave` (#332). The first button, which has the focus, never loses
 * anything: „Zůstat“, or „Uložit a odejít“ where the form can be saved from here. Esc, the cross
 * and the overlay stay too, so beside saving there is no „Zůstat“ and leaving is outlined: three
 * buttons in three colours were too much. Without saving, leaving is the destructive button
 * (DESIGN.md › Colour), as in „Zrušit akci?“.
 */
export function ConfirmLeaveDialog({ guard, description, onSave }: ConfirmLeaveDialogProps) {
  const [isSaving, setIsSaving] = useState(false)
  const didRefuse = useRef(false)
  const saveAndLeave = async (save: () => Promise<boolean>) => {
    setIsSaving(true)
    try {
      if (await save()) guard.leave()
      else {
        didRefuse.current = true
        guard.stay()
      }
    } finally {
      setIsSaving(false)
    }
  }
  return (
    <Dialog
      open={guard.isAsking}
      onOpenChange={(isOpen) => {
        // the save under way decides whether the user leaves
        if (!isOpen && !isSaving) guard.stay()
      }}
    >
      {/* the cross stands in for „Zůstat“: 44 px to tap around its unmoved 16 px icon */}
      <DialogContent
        className="[&_[data-slot=dialog-close]]:after:absolute [&_[data-slot=dialog-close]]:after:-inset-3.5"
        onCloseAutoFocus={(event) => {
          // after a refused save on the field to correct; otherwise the focus would be nowhere
          if (didRefuse.current && focusInvalidField()) event.preventDefault()
          didRefuse.current = false
        }}
      >
        <DialogHeader>
          <DialogTitle>{onSave ? "Máš neuložené změny" : "Odejít bez uložení?"}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {/* saving first, also for the focus: on top on a phone, on the right on desktop */}
        <DialogFooter className={onSave && "flex-col sm:flex-row-reverse sm:justify-start"}>
          {onSave ? (
            <Button
              disabled={isSaving}
              className="min-h-11"
              onClick={() => void saveAndLeave(onSave)}
            >
              {isSaving ? "Ukládám…" : "Uložit a odejít"}
            </Button>
          ) : (
            <Button
              variant="outline"
              className="min-h-11"
              onClick={guard.stay}
            >
              Zůstat
            </Button>
          )}
          <Button
            variant={onSave ? "outline" : "destructive"}
            className="min-h-11"
            disabled={isSaving}
            onClick={guard.leave}
          >
            {onSave ? "Odejít bez uložení" : "Odejít"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
