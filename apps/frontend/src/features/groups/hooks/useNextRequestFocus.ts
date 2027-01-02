import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react"

/**
 * Keeps the focus in the group's requests while they change under it: on the request that came
 * on top, and after the last one on what follows them.
 */
export function useNextRequestFocus(
  currentId: string | undefined,
  /** Where the focus goes once nobody waits. */
  afterLastRef: RefObject<HTMLElement | null>,
) {
  const currentHeadingRef = useRef<HTMLHeadingElement>(null)
  const isFocusDue = useRef(false)
  const isFocusInside = useRef(false)

  const focusNow = useCallback(() => {
    isFocusDue.current = false
    ;(currentHeadingRef.current ?? afterLastRef.current)?.focus()
  }, [afterLastRef])

  useEffect(() => {
    // another admin decided the request on top: its card left with the focus
    const isFocusLost = isFocusInside.current && document.activeElement === document.body
    if (!isFocusDue.current && !isFocusLost) return
    isFocusInside.current = false
    focusNow()
  }, [currentId, focusNow])

  /** For a window whose button left with the request: read when it closes. */
  const nextFocusRef = useMemo(
    () => ({
      get current() {
        return currentHeadingRef.current ?? afterLastRef.current
      },
    }),
    [afterLastRef],
  )

  return {
    currentHeadingRef,
    nextFocusRef,
    /** As soon as another request is on top. */
    focusOnChange: () => {
      isFocusDue.current = true
    },
    focusNow,
    /** For what holds the requests, to notice the focus leaving the page with one of them. */
    focusWatch: {
      onFocus: () => {
        isFocusInside.current = true
      },
      onBlur: () => {
        isFocusInside.current = false
      },
    },
  }
}
