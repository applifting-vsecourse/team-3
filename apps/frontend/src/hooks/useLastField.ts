import { useEffect, useRef, type RefObject } from "react"

/** What one fills in; a choice in the kit is a button with a role. */
const FIELD = "input, textarea, [role=radio], [role=checkbox], [role=combobox]"

/**
 * The field that had the focus last while `isWatching`. The tap that closes a window takes the
 * focus from it, to the cross, „Zpět“ or nowhere, before anything can ask where it was.
 */
export function useLastField(isWatching: boolean): RefObject<HTMLElement | null> {
  const last = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!isWatching) return
    const remember = () => {
      const focused = document.activeElement
      if (focused instanceof HTMLElement && focused.matches(FIELD)) {
        last.current = focused
      }
    }
    document.addEventListener("focusin", remember)
    return () => document.removeEventListener("focusin", remember)
  }, [isWatching])
  return last
}
