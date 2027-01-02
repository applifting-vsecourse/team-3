import type { SwipeDirection } from "@/features/partners/lib/partnerGesture"

/**
 * „Přidat“ (or „Přijmout“, as the button says) and „Teď ne“ in the card's corners, fading in
 * with the drag: the pattern of the „Koná se“ stamp, but secondary and neutral, never lime —
 * DESIGN.md lists where lime may be, and a stamp isn't there.
 */
export function DeckStamps({
  requestRef,
  skipRef,
  shown,
  isAccepting = false,
}: {
  requestRef?: (element: HTMLSpanElement | null) => void
  skipRef?: (element: HTMLSpanElement | null) => void
  shown?: SwipeDirection
  /** Their request waits for me. */
  isAccepting?: boolean
}) {
  return (
    <span aria-hidden>
      <span
        ref={requestRef}
        style={{ opacity: shown === "request" ? 1 : 0 }}
        className="pointer-events-none absolute top-5 left-5 -rotate-8 rounded-md border border-tile-border bg-secondary px-2 py-1 type-stamp text-secondary-foreground"
      >
        {isAccepting ? "Přijmout" : "Přidat"}
      </span>
      <span
        ref={skipRef}
        style={{ opacity: shown === "skip" ? 1 : 0 }}
        className="pointer-events-none absolute top-5 right-5 rotate-8 rounded-md border border-control-border bg-card px-2 py-1 type-stamp text-foreground"
      >
        Teď ne
      </span>
    </span>
  )
}
