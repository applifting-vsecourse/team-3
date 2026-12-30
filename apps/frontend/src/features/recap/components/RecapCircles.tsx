import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

type RecapCirclesProps = {
  /** What is in the logo's three dots; a dot without it stays faint. */
  dots: readonly ReactNode[]
  /** What is in the lime ring, the one still missing. */
  ring?: ReactNode
  className?: string
}

const circle = "flex aspect-square flex-col items-center justify-center rounded-full text-center"

/**
 * The logo as the recap's picture: three dots and the lime ring of the one still missing. The
 * numbers, the people and the persona all sit in the same four circles, so the cards and the
 * shared image are one drawing. Smaller on a low screen, so the next step stays in sight.
 */
export function RecapCircles({ dots, ring, className }: RecapCirclesProps) {
  return (
    <div className={cn("grid w-full max-w-[min(18rem,36dvh)] grid-cols-2 gap-2", className)}>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className={cn(circle, dots[index] ? "bg-tile-on-hero text-hero" : "bg-hero-pattern")}
        >
          {dots[index]}
        </div>
      ))}
      <div className={cn(circle, "border-4 border-primary")}>{ring}</div>
    </div>
  )
}
