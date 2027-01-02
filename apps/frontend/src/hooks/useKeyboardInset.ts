import { useSyncExternalStore } from "react"

/** Less than this is the browser's own bar sliding away, not a keyboard. */
const MIN_KEYBOARD_HEIGHT = 120

function keyboardInset(): number {
  const viewport = window.visualViewport
  // zoomed in with two fingers, the visible part shrinks as well
  if (!viewport || viewport.scale > 1.01) return 0
  const covered = Math.round(window.innerHeight - viewport.height - viewport.offsetTop)
  return covered >= MIN_KEYBOARD_HEIGHT ? covered : 0
}

function subscribe(onChange: () => void) {
  const viewport = window.visualViewport
  viewport?.addEventListener("resize", onChange)
  viewport?.addEventListener("scroll", onChange)
  return () => {
    viewport?.removeEventListener("resize", onChange)
    viewport?.removeEventListener("scroll", onChange)
  }
}

/**
 * How many pixels from the bottom the on-screen keyboard covers. A phone's browser lays the
 * keyboard over the page without telling CSS, so whatever is fixed to the bottom ends up under it.
 */
export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribe, keyboardInset)
}
