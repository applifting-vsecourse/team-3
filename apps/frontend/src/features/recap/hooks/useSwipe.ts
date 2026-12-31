import { useRef, type TouchEvent } from "react"

/** A finger's way across that is a swipe, not a shaky tap. */
const SWIPE_PX = 48

/** One finger across, much more than along: 1 to the next one (leftwards), -1 back. */
export function useSwipe(onSwipe: (direction: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0]
    // two fingers zoom, and touches in a dialog opened from inside bubble here too
    const isOurs = event.touches.length === 1 && event.currentTarget.contains(event.target as Node)
    start.current = touch && isOurs ? { x: touch.clientX, y: touch.clientY } : null
  }
  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const from = start.current
    start.current = null
    const touch = event.changedTouches[0]
    if (!from || !touch) return
    const [x, y] = [touch.clientX - from.x, touch.clientY - from.y]
    if (Math.abs(x) >= SWIPE_PX && Math.abs(x) >= 2 * Math.abs(y)) onSwipe(x < 0 ? 1 : -1)
  }
  return { onTouchStart, onTouchEnd }
}
