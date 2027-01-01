import { useRef } from "react"
import { Loader2 } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/** „Odejít z průvodce?“ A tap beside it does nothing, so a stray one never loses the picks. */
export function OnboardingExit({
  isSaving,
  error,
  onStay,
  onLeave,
  onRestoreFocus,
}: {
  isSaving: boolean
  error?: string
  onStay: () => void
  onLeave: () => void
  onRestoreFocus: () => void
}) {
  const stay = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      open
      isSending={isSaving}
      onOpenChange={(isOpen) => {
        if (!isOpen) onStay()
      }}
    >
      <DialogContent
        shape="question"
        // the wizard covers the bottom navigation, so there is nothing to end above
        className="max-md:bottom-0"
        overlayClassName="hh-wizard-overlay hh-wizard-overlay-raised max-md:bottom-0"
        // „Odejít bez uložení“ comes first and would get the focus: a stray Enter would drop the picks
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          stay.current?.focus()
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onRestoreFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle>Odejít z průvodce?</DialogTitle>
          <DialogDescription>
            Rozdělaný výběr se neuloží a průvodce se příště sám neotevře. Domovské místo i zájmy si
            můžeš později nastavit v profilu.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            onClick={onLeave}
          >
            {isSaving ? <Loader2 className="animate-spin" /> : null}
            Odejít bez uložení
          </Button>
          <Button
            ref={stay}
            type="button"
            disabled={isSaving}
            onClick={onStay}
          >
            Zůstat v průvodci
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
