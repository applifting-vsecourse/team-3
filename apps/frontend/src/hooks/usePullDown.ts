import { useEffect, useRef, type PointerEvent, type RefObject } from "react"

/** Pulled further than this, the window closes; less and it goes back. */
const CLOSING_DISTANCE = 80
/** A finger is never quite still: only past this it is clear which way it goes. */
const DECIDING_DISTANCE = 8
/** Where a finger moving down means something else: picking text or a value. */
const OWN_GESTURE = "input, textarea, select, [contenteditable=true], [role=slider]"

/** Whether anything between the touched element and the window is scrolled, so down scrolls back. */
function isScrolled(from: Element, window: Element): boolean {
  for (let element: Element | null = from; element; element = element.parentElement) {
    if (element.scrollTop > 0) return true
    if (element === window) return false
  }
  return false
}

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

/**
 * The same from anywhere in the window, as the sheets of a phone do it: once what the finger is on
 * is scrolled to its top, pulling further down pulls the window. Touch events and not pointer ones:
 * the browser takes a pointer over for scrolling and the window would never hear of the rest.
 */
export function usePullDownAnywhere(
  windowRef: RefObject<HTMLElement | null>,
  onPull: (distance: number) => void,
  onClose: () => void,
) {
  const callbacks = useRef({ onPull, onClose })
  useEffect(() => {
    callbacks.current = { onPull, onClose }
  })

  useEffect(() => {
    const element = windowRef.current
    if (!element) return
    let start: { x: number; y: number } | null = null
    let distance = 0
    let isPulling = false

    const finish = (isClosing: boolean) => {
      if (isPulling) {
        callbacks.current.onPull(0)
        if (isClosing && distance > CLOSING_DISTANCE) callbacks.current.onClose()
      }
      start = null
      distance = 0
      isPulling = false
    }
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      const target = event.target
      // a second finger is a pinch
      if (event.touches.length !== 1 || !touch || !(target instanceof Element)) {
        return finish(false)
      }
      const isElsewhere =
        target.closest(`${OWN_GESTURE}, [data-slot=dialog-handle]`) !== null ||
        isScrolled(target, element)
      start = isElsewhere ? null : { x: touch.clientX, y: touch.clientY }
    }
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!start || !touch) return
      const x = touch.clientX - start.x
      const y = touch.clientY - start.y
      if (!isPulling) {
        if (Math.max(Math.abs(x), Math.abs(y)) < DECIDING_DISTANCE) return
        // up or to the side: scrolling, until the finger is lifted
        if (y <= Math.abs(x)) {
          start = null
          return
        }
        isPulling = true
      }
      // or iOS bounces the content inside the window too
      if (event.cancelable) event.preventDefault()
      distance = Math.max(0, y)
      callbacks.current.onPull(distance)
    }
    const onEnd = () => finish(true)
    const onCancel = () => finish(false)

    element.addEventListener("touchstart", onStart, { passive: true })
    // React's own touchmove is passive and can't prevent anything
    element.addEventListener("touchmove", onMove, { passive: false })
    element.addEventListener("touchend", onEnd)
    element.addEventListener("touchcancel", onCancel)
    return () => {
      element.removeEventListener("touchstart", onStart)
      element.removeEventListener("touchmove", onMove)
      element.removeEventListener("touchend", onEnd)
      element.removeEventListener("touchcancel", onCancel)
    }
  }, [windowRef])
}
