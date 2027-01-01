import { useRef, type PointerEvent } from "react"

/** Pulled further than this, the window closes; less and it goes back. */
const CLOSING_DISTANCE = 80

/**
 * Lets a window's handle pull it down and close it, as people know it from their phone.
 * `onPull` gets how far down it is now (0: back in place).
 */
export function usePullDown(onPull: (distance: number) => void, onClose: () => void) {
  const startY = useRef<number | null>(null)

  const end = (event: PointerEvent, isCancelled: boolean) => {
    if (startY.current === null) return
    const distance = event.clientY - startY.current
    startY.current = null
    // back in place even when it closes: with something typed in, the window asks and stays
    onPull(0)
    if (!isCancelled && distance > CLOSING_DISTANCE) onClose()
  }

  return {
    onPointerDown: (event: PointerEvent) => {
      startY.current = event.clientY
      event.currentTarget.setPointerCapture?.(event.pointerId)
    },
    onPointerMove: (event: PointerEvent) => {
      if (startY.current !== null) onPull(Math.max(0, event.clientY - startY.current))
    },
    onPointerUp: (event: PointerEvent) => end(event, false),
    onPointerCancel: (event: PointerEvent) => end(event, true),
  }
}
