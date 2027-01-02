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
      const from = opener.current
      // Safari doesn't focus a clicked button: <body> was active then, and it never leaves the page
      const isBackPossible = from?.isConnected && from !== document.body
      // the page didn't move under the window; only what comes instead may be out of view
      if (isBackPossible) from.focus({ preventScroll: true })
      else fallbackRef?.current?.focus()
    },
  }
}
