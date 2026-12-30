import { useCallback, type RefObject } from "react"
import { Undo2 } from "lucide-react"

import { Button } from "@/components/ui/button"

/**
 * „Vrátit předchozí“, only while there is a skip to undo. It goes away once used, also by a key
 * pressed on it: the focus then moves to „Teď ne“, so the arrow keys keep working.
 */
export function UndoButton({
  onUndo,
  skipButtonRef,
}: {
  onUndo: () => void
  skipButtonRef: RefObject<HTMLButtonElement | null>
}) {
  // the cleanup runs before the button leaves the page, while it still has the focus
  const attach = useCallback(
    (button: HTMLButtonElement | null) => {
      if (!button) return
      return () => {
        if (document.activeElement === button) skipButtonRef.current?.focus({ preventScroll: true })
      }
    },
    [skipButtonRef],
  )
  return (
    <Button
      type="button"
      ref={attach}
      variant="ghost"
      className="ml-auto min-h-11 shrink-0"
      onClick={onUndo}
    >
      <Undo2 aria-hidden /> Vrátit předchozí
    </Button>
  )
}
