import { useCallback } from "react"

/** The edge fade's 2 rem (useEdgeFade): the active tab stops clear of it. */
const EDGE = 32

/** Scrolls the strip sideways just enough to show its active tab; the page never moves. */
function reveal(strip: HTMLElement) {
  if (strip.scrollWidth <= strip.clientWidth) return
  const active = strip.querySelector('[role="tab"][data-state="active"]')
  if (!active) return
  const edges = strip.getBoundingClientRect()
  const tab = active.getBoundingClientRect()
  // the browser stops at the strip's own ends, so the first and the last tab need no exception
  if (tab.left < edges.left + EDGE) strip.scrollLeft -= edges.left + EDGE - tab.left
  else if (tab.right > edges.right - EDGE) strip.scrollLeft += tab.right - edges.right + EDGE
}

/**
 * Keeps the active tab of a sideways-scrolling strip in sight: on opening the page at it
 * (`?tab=ulozene`), once the counts widen the tabs before it, and when the phone is turned. Not
 * `scrollIntoView`, which may scroll the page too, and no focus: the user hasn't asked for either.
 * A strip the user scrolled away stays there until one of those happens.
 */
export function useActiveTabInView<T extends HTMLElement>() {
  return useCallback((node: T | null) => {
    if (!node) return
    const update = () => reveal(node)
    update()
    const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update)
    resize?.observe(node)
    for (const child of node.children) resize?.observe(child)
    const mutation = new MutationObserver(update)
    mutation.observe(node, { subtree: true, attributeFilter: ["data-state"] })
    return () => {
      resize?.disconnect()
      mutation.disconnect()
    }
  }, [])
}
