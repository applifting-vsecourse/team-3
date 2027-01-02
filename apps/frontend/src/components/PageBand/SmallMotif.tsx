import { cn } from "@/lib/utils"

import { MotifCircles } from "./MotifCircles"

/**
 * The whole logo, small, as a phone has it (Figma: Motiv loga / Mobil). Where it stands is the
 * page's: `CornerMotif` in a band's corner, beside the title on the landing page. Under 360 px it
 * would reach a long title, so it hides. Decoration.
 */
export function SmallMotif({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 71 71"
      width={71}
      height={71}
      className={cn("pointer-events-none absolute max-xs:hidden", className)}
    >
      <MotifCircles
        size={34}
        gap={3}
        stroke={2}
      />
    </svg>
  )
}
