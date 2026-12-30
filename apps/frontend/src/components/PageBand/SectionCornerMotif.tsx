import { MotifCircles } from "./MotifCircles"

/**
 * A section band's motif on a phone (N41, Figma C-01 › Motiv loga (nad záložkami)): the whole
 * logo, small, in the bottom right corner — 34 px dots, the ring 60 % above the band's edge, so
 * the cut reads as meant. Under 360 px it would reach a long title, so it hides.
 */
export function SectionCornerMotif() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden max-xs:hidden md:hidden"
    >
      <svg
        viewBox="0 0 71 71"
        width={71}
        height={71}
        className="absolute right-4 -bottom-3.5"
      >
        <MotifCircles
          size={34}
          gap={3}
          stroke={2}
        />
      </svg>
    </div>
  )
}
