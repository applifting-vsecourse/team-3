import { useEffect, useRef, useState } from "react"
import { useLocation } from "@tanstack/react-router"

/**
 * Says the new page's title after a navigation in the app (QA-A171, WCAG 4.1.3), as Next.js'
 * route announcer does: the browser announces nothing when a single-page app swaps its content.
 * Only a new page — a filter or a search changes the URL's search, not the page. The title is
 * read once the page has set it (Seo).
 */
export function RouteAnnouncer() {
  const pathname = useLocation({ select: (location) => location.pathname })
  const [message, setMessage] = useState("")
  const isFirst = useRef(true)
  useEffect(() => {
    // the first page is announced by the browser itself
    if (isFirst.current) {
      isFirst.current = false
      return
    }
    const timer = setTimeout(() => setMessage(document.title), 100)
    return () => clearTimeout(timer)
  }, [pathname])
  return (
    <p
      role="status"
      aria-live="polite"
      aria-atomic
      className="sr-only"
    >
      {message}
    </p>
  )
}
