import { useRef, type RefObject } from "react"

/**
 * For a window opened without `DialogTrigger`, where Radix gives the focus back to nobody: back to
 * the button it was opened with, or to the fallback once that button has left the page.
 */
export function useOpenerFocus(fallbackRef?: RefObject<HTMLElement | null>) {
  const opener = useRef<HTMLElement | null>(null)
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault()
      ;(opener.current?.isConnected ? opener.current : fallbackRef?.current)?.focus()
    },
  }
}
