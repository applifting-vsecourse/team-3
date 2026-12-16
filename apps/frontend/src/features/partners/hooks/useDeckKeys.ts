import { useCallback, useLayoutEffect, useRef } from "react"

/**
 * ← → and Backspace only while focus is in the deck: no single-key shortcuts for the whole page
 * (WCAG 2.1.4). A native listener, as the section itself isn't interactive. Returns the ref
 * callback for the section; the handler always sees the latest render.
 */
export function useDeckKeys(onKeyDown: (event: KeyboardEvent) => void) {
  const handler = useRef(onKeyDown)
  useLayoutEffect(() => {
    handler.current = onKeyDown
  })
  return useCallback((node: HTMLElement | null) => {
    if (!node) return
    const listener = (event: KeyboardEvent) => handler.current(event)
    node.addEventListener("keydown", listener)
    return () => node.removeEventListener("keydown", listener)
  }, [])
}
