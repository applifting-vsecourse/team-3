import { useState, useSyncExternalStore } from "react"

import { isWindowOpen, subscribeToWindows } from "@/lib/openWindows"

import { DESKTOP_QUERY } from "./useMediaQuery"

const matchesDesktop = () =>
  // jsdom (tests) has no matchMedia
  typeof window.matchMedia === "function" && window.matchMedia(DESKTOP_QUERY).matches

function createStore() {
  let isShownDesktop = matchesDesktop()
  return {
    subscribe: (onChange: () => void) => {
      const unsubscribe = subscribeToWindows(onChange)
      if (typeof window.matchMedia !== "function") return unsubscribe
      const list = window.matchMedia(DESKTOP_QUERY)
      list.addEventListener("change", onChange)
      return () => {
        unsubscribe()
        list.removeEventListener("change", onChange)
      }
    },
    get: () => {
      if (!isWindowOpen()) isShownDesktop = matchesDesktop()
      return isShownDesktop
    },
  }
}

/**
 * For a page that builds a different tree on a phone and on desktop. Turning a tablet would build
 * it anew together with the window open in it, and what was typed there would be gone. So while a
 * window is open the page under it keeps its layout and changes once the window closes.
 */
export function useIsDesktopLayout(): boolean {
  const [store] = useState(createStore)
  return useSyncExternalStore(store.subscribe, store.get)
}
