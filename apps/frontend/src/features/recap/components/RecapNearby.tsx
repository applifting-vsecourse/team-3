import { MapPin, Megaphone, UserRound } from "lucide-react"

import type { Recap } from "@/features/recap/api/recapSchemas"

const NEARBY_POSITIONS = [
  { top: "6%", left: "15%" },
  { bottom: "22%", right: "-2%" },
  { bottom: "18%", left: "6%" },
]

/** A local audience, without identifying anybody or promising a number of attendees. */
export function RecapNearby({ recap }: { recap: Recap }) {
  return (
    <div
      aria-hidden
      className="relative grid aspect-square w-[min(90%,40dvh)] max-w-xs place-items-center rounded-full border border-hero/20 md:max-w-[clamp(7rem,calc(100dvh-29rem),19rem)] [@media(orientation:portrait)_and_(max-height:42rem)]:w-[25dvh]"
    >
      <div className="absolute inset-[15%] rounded-full border border-hero/40 motion-safe:duration-700 motion-safe:animate-in motion-safe:zoom-in-50" />
      <div className="grid aspect-square w-2/5 place-items-center rounded-full bg-hero text-on-hero">
        <Megaphone
          className="size-1/2"
          strokeWidth={1.5}
        />
      </div>
      {NEARBY_POSITIONS.map((position, index) => (
        <div
          key={position.left ?? position.right}
          style={{ ...position, animationDelay: `${index * 110}ms` }}
          className="absolute grid aspect-square w-1/5 place-items-center rounded-full border-2 border-primary-edge bg-primary text-primary-foreground motion-safe:duration-500 motion-safe:animate-in motion-safe:fill-mode-both motion-safe:zoom-in-50"
        >
          <UserRound className="size-1/2" />
        </div>
      ))}
      {recap.topPlace && (
        <div className="absolute -bottom-2 flex max-w-full items-center gap-1 rounded-full bg-hero px-4 py-2 text-sm font-bold text-on-hero">
          <MapPin className="size-4 shrink-0" />
          <span className="truncate">{recap.topPlace.name}</span>
        </div>
      )}
    </div>
  )
}
