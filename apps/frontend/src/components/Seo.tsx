import { useEffect } from "react"

const DEFAULT_TITLE = "HobbyHub"

type SeoProps = {
  title?: string
  /** Not for search results: the 404 page (QA-A011). */
  isNoIndex?: boolean
}

export function Seo({ title, isNoIndex = false }: SeoProps) {
  useEffect(() => {
    document.title = title ? `${title} • ${DEFAULT_TITLE}` : DEFAULT_TITLE
  }, [title])
  useEffect(() => {
    if (!isNoIndex) return
    const robots = document.createElement("meta")
    robots.name = "robots"
    robots.content = "noindex"
    document.head.append(robots)
    return () => robots.remove()
  }, [isNoIndex])
  return null
}
