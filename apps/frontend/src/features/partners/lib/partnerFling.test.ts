import { describe, expect, it } from "vitest"

import { cardTransform, flingOf } from "@/features/partners/lib/partnerFling"
import {
  BUTTON_FLING,
  CROSSFADE_MS,
  FLING_TILT_DEG,
  flingDurationMs,
  tiltDeg,
} from "@/features/partners/lib/partnerGesture"

const context = { cardWidth: 400, viewportWidth: 1000, isReducedMotion: false }

describe("cardTransform", () => {
  it("moves a fifth of the vertical drag, so the card stays near its row", () => {
    expect(cardTransform(10, 50, 3)).toBe("translate3d(10px, 10px, 0) rotate(3deg)")
  })
})

describe("flingOf", () => {
  it("a button sends the card from the middle past the screen's edge, in the button's time", () => {
    expect(flingOf("request", { dx: 0, dy: 0, vx: 0 }, context)).toEqual({
      from: cardTransform(0, 0, 0),
      to: cardTransform(1400, 0, BUTTON_FLING.tiltDeg),
      durationMs: BUTTON_FLING.durationMs,
      isFade: false,
    })
    expect(flingOf("skip", { dx: 0, dy: 0, vx: 0 }, context).to).toBe(
      cardTransform(-1400, 0, -BUTTON_FLING.tiltDeg),
    )
  })

  it("a drag goes on from where it let go, at its speed", () => {
    const start = { dx: 150, dy: 20, vx: 1.2 }
    expect(flingOf("request", start, context)).toEqual({
      from: cardTransform(150, 20, tiltDeg(150, 400)),
      to: cardTransform(1400, 20 + 1.2 * 120, FLING_TILT_DEG),
      durationMs: flingDurationMs(1250, 1.2),
      isFade: false,
    })
  })

  it("under reduced motion the card fades where it is, untilted", () => {
    const start = { dx: 150, dy: 20, vx: 1.2 }
    expect(flingOf("skip", start, { ...context, isReducedMotion: true })).toEqual({
      from: cardTransform(150, 20, 0),
      to: cardTransform(150, 20, 0),
      durationMs: CROSSFADE_MS,
      isFade: true,
    })
  })
})
