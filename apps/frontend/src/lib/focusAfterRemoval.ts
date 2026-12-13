/**
 * Where the focus goes when an action removes its own row (QA-A172, WCAG 2.4.3): read before the
 * row goes, used after. The next row's first control, else the previous one's, else `stays` when
 * the list goes with its last row, else the list's heading (or the list), so the keyboard doesn't
 * fall to <body> and start over at the header. Gmail and GitHub move on to the next item the same
 * way; ManagedRequests does it for events.
 */
export function focusAfterRemoval(item: Element | null, stays?: HTMLElement | null): () => void {
  if (!item) return () => undefined
  const neighbours = [item.nextElementSibling, item.previousElementSibling]
  const section = item.closest("section")
  const list = item.closest("ul, ol")
  return () => {
    for (const neighbour of neighbours) {
      const control = neighbour?.isConnected
        ? neighbour.querySelector<HTMLElement>("button:not([disabled]), a[href]")
        : null
      if (control) {
        control.focus()
        return
      }
    }
    const fallback =
      stays ?? section?.querySelector<HTMLElement>("h2, h3") ?? (list as HTMLElement | null)
    if (!fallback?.isConnected) return
    if (!fallback.hasAttribute("tabindex")) fallback.tabIndex = -1
    fallback.focus()
  }
}
