import type { CSSProperties } from "react"
import { createPortal } from "react-dom"

import type { PhotoFlight } from "@/features/onboarding/lib/photoFlight"

export function SelectionFlight({ flight, onEnd }: { flight?: PhotoFlight; onEnd: () => void }) {
  if (!flight) return null
  const style = {
    left: flight.left,
    top: flight.top,
    "--travel-x": `${flight.x}px`,
    "--travel-y": `${flight.y}px`,
  } as CSSProperties

  return createPortal(
    <img
      key={flight.id}
      src={flight.src}
      alt=""
      aria-hidden
      onAnimationEnd={onEnd}
      className="hh-wizard-flight pointer-events-none fixed z-[70] size-16 rounded-lg border-2 border-primary object-cover shadow-lg motion-reduce:hidden"
      style={style}
    />,
    document.body,
  )
}
