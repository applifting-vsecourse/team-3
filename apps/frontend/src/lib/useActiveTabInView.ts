import { useCallback } from "react"

/** The edge fade's 2 rem (useEdgeFade): the active tab stops clear of it. */
const EDGE = 32

const activeTab = (strip: HTMLElement) => strip.querySelector('[role="tab"][data-state="active"]')

/** Scrolls the strip sideways just enough to show its active tab; the page never moves. */
function reveal(strip: HTMLElement) {
  if (strip.scrollWidth <= strip.clientWidth) return
  const active = activeTab(strip)
  if (!active) return
  const edges = strip.getBoundingClientRect()
  const tab = active.getBoundingClientRect()
  // the browser stops at the strip's own ends, so the first and the last tab need no exception
  if (tab.left < edges.left + EDGE) strip.scrollLeft -= edges.left + EDGE - tab.left
  else if (tab.right > edges.right - EDGE) strip.scrollLeft += tab.right - edges.right + EDGE
}

/**
 * Keeps the active tab of a sideways-scrolling strip in sight: on opening the page at it
 * (`?tab=ulozene`), once the counts widen the tabs before it, when another tab is picked and when
 * the phone is turned. Not `scrollIntoView`, which may scroll the page too, and no focus: the user
 * hasn't asked for either. Once the user scrolls the strip, new counts alone leave it where they
 * put it.
 */
export function useActiveTabInView<T extends HTMLElement>() {
  return useCallback((node: T | null) => {
    if (!node) return
    let hasUserInput = false
    let isMovedByUser = false
    let placedAt = 0
    const show = () => {
      reveal(node)
      placedAt = node.scrollLeft
      hasUserInput = false
      isMovedByUser = false
    }
    // a scroll event alone may be the router's: it puts scrolled elements back after a navigation
    const onInput = () => {
      hasUserInput = true
    }
    const onScroll = () => {
      if (hasUserInput && Math.abs(node.scrollLeft - placedAt) > 1) isMovedByUser = true
    }
    // back on the active tab with the keyboard: it is looked at again
    const onFocus = (event: FocusEvent) => {
      if (event.target === activeTab(node)) show()
    }
    show()
    node.addEventListener("touchmove", onInput, { passive: true })
    node.addEventListener("wheel", onInput, { passive: true })
    node.addEventListener("scroll", onScroll, { passive: true })
    node.addEventListener("focusin", onFocus)
    const resize =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver((entries) => {
            const isStripResized = entries.some((entry) => entry.target === node)
            if (isStripResized || !isMovedByUser) show()
          })
    resize?.observe(node)
    for (const child of node.children) resize?.observe(child)
    const mutation = new MutationObserver(show)
    mutation.observe(node, { subtree: true, attributeFilter: ["data-state"] })
    return () => {
      node.removeEventListener("touchmove", onInput)
      node.removeEventListener("wheel", onInput)
      node.removeEventListener("scroll", onScroll)
      node.removeEventListener("focusin", onFocus)
      resize?.disconnect()
      mutation.disconnect()
    }
  }, [])
}
