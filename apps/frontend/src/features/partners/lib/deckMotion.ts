import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery"

import { cardTransform } from "@/features/partners/lib/partnerFling"
import {
  BUTTON_FLING,
  dragProgress,
  SPRING_BACK_MS,
  tiltDeg,
} from "@/features/partners/lib/partnerGesture"

export const FLY_EASING = "cubic-bezier(0.16, 1, 0.3, 1)"
/** „Vrátit“ brings the card back in this long. */
const UNDO_MS = 300
const SPRING_EASING = "cubic-bezier(0.34, 1.56, 0.64, 1)"

/** The two stamps on the top card, set straight on the element during a drag. */
export type Stamps = { request: HTMLSpanElement | null; skip: HTMLSpanElement | null }

export const isReducedMotion = () =>
  typeof window.matchMedia === "function" && window.matchMedia(REDUCED_MOTION_QUERY).matches

// a bonus where the browser has it (Android); never the only feedback (iOS has no API)
export const buzz = (pattern: number | number[]) => {
  if (typeof navigator.vibrate === "function") navigator.vibrate(pattern)
}

/**
 * One frame of a drag, written to the elements and not through React state, so it keeps up with
 * the finger. Returns whether the drag is past the threshold now, to buzz once on crossing it.
 */
export function paintDrag(
  cards: { top: HTMLElement; next: HTMLElement | null; stamps: Stamps },
  dx: number,
  dy: number,
  hasPassedThreshold: boolean,
): boolean {
  const { top, next, stamps } = cards
  const width = top.offsetWidth || 1
  const isReduced = isReducedMotion()
  const progress = dragProgress(dx, width)
  top.style.transform = cardTransform(dx, dy, isReduced ? 0 : tiltDeg(dx, width))
  for (const [stamp, isShown] of [
    [stamps.request, dx > 0],
    [stamps.skip, dx < 0],
  ] as const) {
    if (!stamp) continue
    stamp.style.opacity = String(isShown ? progress : 0)
    // it lands from a little bigger, as a stamp does; under reduced motion just appears
    stamp.style.scale = isReduced ? "" : String(1.3 - 0.3 * progress)
  }
  if (next && !isReduced) {
    next.style.transform = `translateY(${12 * (1 - progress)}px) scale(${0.95 + 0.05 * progress})`
  }
  if (progress >= 1 && !hasPassedThreshold) buzz(8)
  return progress >= 1
}

/** Back to the middle with a slight overshoot; under reduced motion it is simply there. */
export function springBack(cards: { top: HTMLElement; next: HTMLElement | null; stamps: Stamps }) {
  const { top, next, stamps } = cards
  top.style.transition = isReducedMotion()
    ? "none"
    : `transform ${SPRING_BACK_MS}ms ${SPRING_EASING}`
  top.style.transform = ""
  for (const stamp of [stamps.request, stamps.skip]) {
    if (!stamp) continue
    stamp.style.transition = "opacity 150ms ease-out"
    stamp.style.opacity = "0"
  }
  if (next) {
    next.style.transition = ""
    next.style.transform = ""
  }
}

/** „Vrátit“: the card comes back from the left, where „Teď ne“ sent it (motion-safe). */
export function flyBackIn(element: HTMLElement) {
  if (isReducedMotion() || typeof element.animate !== "function") return
  element.animate(
    [
      { transform: cardTransform(-(window.innerWidth * 0.6), 0, -BUTTON_FLING.tiltDeg) },
      { transform: "none" },
    ],
    { duration: UNDO_MS, easing: FLY_EASING },
  )
}
