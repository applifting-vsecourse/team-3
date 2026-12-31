import { useEffect, useRef, type RefObject } from "react"

/**
 * The text field that had the focus last while `isWatching`. The tap that closes a window takes the
 * focus from it, to the cross, „Zpět“ or nowhere, before anything can ask where it was.
 */
export function useLastField(isWatching: boolean): RefObject<HTMLElement | null> {
  const last = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!isWatching) return
    const remember = () => {
      const focused = document.activeElement
      if (focused instanceof HTMLElement && focused.matches("input, textarea")) {
        last.current = focused
      }
    }
    document.addEventListener("focusin", remember)
    return () => document.removeEventListener("focusin", remember)
  }, [isWatching])
  return last
}
