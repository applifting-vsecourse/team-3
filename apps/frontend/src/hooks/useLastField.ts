import { useEffect, useRef, type RefObject } from "react"

/**
 * What had the focus last while `isWatching`. A tap beside a window takes the focus from its field
 * to nowhere before anything can ask where it was.
 */
export function useLastField(isWatching: boolean): RefObject<HTMLElement | null> {
  const last = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!isWatching) return
    const remember = () => {
      const focused = document.activeElement
      if (focused instanceof HTMLElement && focused !== document.body) last.current = focused
    }
    document.addEventListener("focusin", remember)
    return () => document.removeEventListener("focusin", remember)
  }, [isWatching])
  return last
}
