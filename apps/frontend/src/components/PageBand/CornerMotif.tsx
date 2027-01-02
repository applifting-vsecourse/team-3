import { SmallMotif } from "./SmallMotif"

/** A band's motif on a phone: in the bottom right corner, cut by the band's edge. */
export function CornerMotif() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden md:hidden"
    >
      <SmallMotif className="right-4 -bottom-3.5" />
    </div>
  )
}
