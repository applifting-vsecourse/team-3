import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

type RecapClusterProps = {
  /** One to three: the activities' photos, the friends. */
  dots: readonly ReactNode[]
  /** What is in the ring; without it there is none, never an empty circle. */
  ring?: ReactNode
  /** The ring's colours, by the card's ground. */
  ringClassName?: string
  /** A card with more to say under the picture makes it smaller. */
  className?: string
}

type Place = { left: number; top: number; size: number }

/** In percent of the square. Three dots and the ring are the logo itself. */
const DOTS: readonly (readonly Place[])[] = [
  [],
  [{ left: 0, top: 0, size: 80 }],
  [
    { left: 0, top: 0, size: 49 },
    { left: 51, top: 0, size: 49 },
  ],
  [
    { left: 0, top: 0, size: 49 },
    { left: 51, top: 0, size: 49 },
    { left: 0, top: 51, size: 49 },
  ],
]
const RING: readonly Place[] = [
  { left: 6, top: 6, size: 88 },
  { left: 54, top: 54, size: 46 },
  { left: 25.5, top: 45, size: 49 },
  { left: 51, top: 51, size: 49 },
]
/** Without the ring there is nobody to make room for. */
const ALONE: readonly (readonly Place[])[] = [
  [],
  [{ left: 6, top: 6, size: 88 }],
  [
    { left: 0, top: 0, size: 56 },
    { left: 44, top: 44, size: 56 },
  ],
  [
    { left: 0, top: 3, size: 49 },
    { left: 51, top: 3, size: 49 },
    { left: 25.5, top: 48, size: 49 },
  ],
]

const circle =
  "absolute flex aspect-square flex-col items-center justify-center overflow-hidden rounded-full text-center motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:duration-500"
const at = ({ left, top, size }: Place) => ({
  left: `${left}%`,
  top: `${top}%`,
  width: `${size}%`,
})

/**
 * The logo as a picture: dots and the ring of one more. It has only as many circles as there is
 * something to show, laid out to fill the same square. Smaller on a low screen, so the next step
 * stays in sight.
 */
export function RecapCluster({ dots, ring, ringClassName, className }: RecapClusterProps) {
  const shown = dots.slice(0, 3)
  const places = ring ? DOTS[shown.length] : ALONE[shown.length]
  const ringPlace = RING[shown.length]
  return (
    <div
      className={cn(
        "relative aspect-square w-full max-w-[min(22rem,44dvh)] low-wide:max-w-[60dvh]",
        className,
      )}
    >
      {shown.map((dot, index) => {
        const place = places?.[index]
        return place ? (
          <div
            key={index}
            className={circle}
            style={at(place)}
          >
            {dot}
          </div>
        ) : null
      })}
      {ring && ringPlace ? (
        <div
          className={cn(circle, ringClassName)}
          style={at(ringPlace)}
        >
          {ring}
        </div>
      ) : null}
    </div>
  )
}
