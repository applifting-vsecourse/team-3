import type { Partner } from "@/features/partners/api/partnersSchemas"
import {
  BUTTON_FLING,
  CROSSFADE_MS,
  FLING_TILT_DEG,
  flingDurationMs,
  tiltDeg,
  type SwipeDirection,
} from "@/features/partners/lib/partnerGesture"

export const cardTransform = (dx: number, dy: number, tilt: number) =>
  `translate3d(${dx}px, ${dy * 0.2}px, 0) rotate(${tilt}deg)`

/** Where the drag let go; all zero for a button or a key. */
export type FlingStart = { dx: number; dy: number; vx: number }

/** How a card leaves: from where it is, out past the screen's edge, or a fade in place. */
export type Fling = { from: string; to: string; durationMs: number; isFade: boolean }

/** A card on its way off; the deck has moved on underneath already. */
export type Leaving = Fling & { partner: Partner; direction: SwipeDirection }

type FlingContext = { cardWidth: number; viewportWidth: number; isReducedMotion: boolean }

/** The way off for a card sent by a drag, a button or a key. */
export function flingOf(
  direction: SwipeDirection,
  start: FlingStart,
  { cardWidth, viewportWidth, isReducedMotion }: FlingContext,
): Fling {
  const sign = direction === "request" ? 1 : -1
  const isButton = start.dx === 0 && start.vx === 0
  const from = cardTransform(start.dx, start.dy, isReducedMotion ? 0 : tiltDeg(start.dx, cardWidth))
  if (isReducedMotion) {
    return {
      from,
      to: cardTransform(start.dx, start.dy, 0),
      durationMs: CROSSFADE_MS,
      isFade: true,
    }
  }
  const endX = sign * (viewportWidth + cardWidth)
  return {
    from,
    to: cardTransform(
      endX,
      start.dy + start.vx * 120,
      sign * (isButton ? BUTTON_FLING.tiltDeg : FLING_TILT_DEG),
    ),
    durationMs: isButton
      ? BUTTON_FLING.durationMs
      : flingDurationMs(Math.abs(endX - start.dx), start.vx),
    isFade: false,
  }
}
