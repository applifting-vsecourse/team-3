import { useBlocker } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type UnsavedChangesGuardProps = {
  /** Something typed and not saved yet. */
  isDirty: boolean
  /** A way out that takes the draft along (e.g. „Pořádá“ switching forms): not asked about. */
  isCarriedTo?: (pathname: string) => boolean
}

/**
 * Leaving a form with unsaved changes asks first (QA-A103, as Meetup, Eventbrite and Luma do):
 * a link in the app opens „Odejít bez uložení?“, closing or reloading the tab the browser's own
 * question. Nothing is asked once there is nothing to lose.
 */
export function UnsavedChangesGuard({ isDirty, isCarriedTo }: UnsavedChangesGuardProps) {
  const blocker = useBlocker({
    shouldBlockFn: ({ next }) => isDirty && !isCarriedTo?.(next.pathname),
    enableBeforeUnload: () => isDirty,
    withResolver: true,
  })
  return (
    <Dialog
      open={blocker.status === "blocked"}
      onOpenChange={(isOpen) => {
        if (!isOpen) blocker.reset?.()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Odejít bez uložení?</DialogTitle>
          <DialogDescription>Co máš ve formuláři rozepsané, se ztratí.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => blocker.reset?.()}
          >
            Zůstat
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => blocker.proceed?.()}
          >
            Odejít
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
