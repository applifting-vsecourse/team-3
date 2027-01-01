import { useEffect, useRef, type MouseEvent, type PointerEvent, type RefObject } from "react"

import { paintDrag, springBack, type Stamps } from "@/features/partners/lib/deckMotion"
import type { FlingStart } from "@/features/partners/lib/partnerFling"
import {
  dragIntent,
  releaseDirection,
  type SwipeDirection,
} from "@/features/partners/lib/partnerGesture"

type Drag = {
  pointerId: number
  x0: number
  y0: number
  dx: number
  dy: number
  /** px/ms, from the last two samples */
  vx: number
  t: number
  intent?: "drag" | "scroll"
}

type Options = {
  topRef: RefObject<HTMLDivElement | null>
  nextRef: RefObject<HTMLDivElement | null>
  stampsRef: RefObject<Stamps>
  /** Input waits a moment after a commit, so a double click doesn't skip two people. */
  isLockedRef: RefObject<boolean>
  canRequest: boolean
  commit: (direction: SwipeDirection, start: FlingStart) => void
}

/** The swipe: a shortcut for the buttons, painted straight on the card while it follows. */
export function useDeckDrag({
  topRef,
  nextRef,
  stampsRef,
  isLockedRef,
  canRequest,
  commit,
}: Options) {
  const drag = useRef<Drag | null>(null)
  const frame = useRef(0)
  const isPastThreshold = useRef(false)
  const wasDragged = useRef(false)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const startDrag = (element: HTMLDivElement, pointerId: number) => {
    wasDragged.current = true
    try {
      // the drag goes on when the pointer leaves the card
      element.setPointerCapture(pointerId)
    } catch {
      // a pointer that is no longer active (or a test) can't be captured; the drag still works
    }
    element.style.transition = "none"
    if (nextRef.current) nextRef.current.style.transition = "none"
    element.dataset.dragging = ""
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || isLockedRef.current || !topRef.current) return
    wasDragged.current = false
    isPastThreshold.current = false
    const { pointerId, clientX: x0, clientY: y0, timeStamp: t } = event
    drag.current = { pointerId, x0, y0, dx: 0, dy: 0, vx: 0, t }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current
    const element = topRef.current
    if (gesture?.pointerId !== event.pointerId || !element) return
    const dx = event.clientX - gesture.x0
    const dy = event.clientY - gesture.y0
    if (!gesture.intent) {
      gesture.intent = dragIntent(dx, dy)
      // the page scrolls on; the card isn't dragged
      if (gesture.intent === "scroll") drag.current = null
      if (gesture.intent === "drag") startDrag(element, event.pointerId)
    }
    if (gesture.intent !== "drag") return
    const dt = event.timeStamp - gesture.t
    if (dt > 0) gesture.vx = (dx - gesture.dx) / dt
    Object.assign(gesture, { dx, dy, t: event.timeStamp })
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      if (!topRef.current) return
      const cards = { top: topRef.current, next: nextRef.current, stamps: stampsRef.current }
      isPastThreshold.current = paintDrag(cards, dx, dy, isPastThreshold.current)
    })
  }

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current
    const element = topRef.current
    drag.current = null
    if (gesture?.pointerId !== event.pointerId || gesture.intent !== "drag" || !element) return
    cancelAnimationFrame(frame.current)
    delete element.dataset.dragging
    const direction =
      event.type === "pointercancel"
        ? undefined
        : releaseDirection(gesture.dx, gesture.vx, element.offsetWidth || 1)
    if (direction && (direction === "skip" || canRequest)) {
      // a drag is never „a button“: keep its speed off zero
      commit(direction, { dx: gesture.dx, dy: gesture.dy, vx: gesture.vx || 0.0001 })
      return
    }
    springBack({ top: element, next: nextRef.current, stamps: stampsRef.current })
    // past the limit the card stays; the commit says so instead of a silent return
    if (direction === "request") commit(direction, { dx: 0, dy: 0, vx: 0 })
  }

  // a drag that ended on the name doesn't open the profile
  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!wasDragged.current) return
    event.preventDefault()
    event.stopPropagation()
    wasDragged.current = false
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
    onClickCapture,
  }
}
