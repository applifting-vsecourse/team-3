import { useEffect } from "react"

const DEFAULT_TITLE = "HobbyHub"

type SeoProps = {
  title?: string
  /** Not for search results: the 404 page (QA-A011). */
  isNoIndex?: boolean
  /** schema.org JSON-LD for search engines, already escaped (QA-A019, `structuredDataJson`). */
  structuredData?: string | null
}

export function Seo({ title, isNoIndex = false, structuredData = null }: SeoProps) {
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
  useEffect(() => {
    if (!structuredData) return
    const script = document.createElement("script")
    script.type = "application/ld+json"
    script.textContent = structuredData
    document.head.append(script)
    return () => script.remove()
  }, [structuredData])
  return null
}
