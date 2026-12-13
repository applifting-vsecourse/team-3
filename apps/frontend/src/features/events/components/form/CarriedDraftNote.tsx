import { useEffect, useState } from "react"

/**
 * The line under „Pořádá“ saying what the switch kept (QA-11). The live region is there from the
 * first render and empty; the text comes after it, so a screen reader announces it (review #521).
 */
export function CarriedDraftNote({ note }: { note: string | null | undefined }) {
  const [shown, setShown] = useState<string | null>(null)
  // a tick later, once the empty region is in the page
  useEffect(() => {
    const timer = setTimeout(() => setShown(note ?? null), 50)
    return () => clearTimeout(timer)
  }, [note])
  return (
    <p
      role="status"
      className="text-sm text-muted-foreground empty:hidden"
    >
      {shown}
    </p>
  )
}
