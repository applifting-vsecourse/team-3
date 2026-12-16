import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Seo } from "@/components/Seo"

const jsonLd = () => document.head.querySelector('script[type="application/ld+json"]')

describe("Seo structured data (QA-A019)", () => {
  it("puts the JSON-LD into the head while the page is open, and takes it away after", () => {
    const { unmount } = render(<Seo structuredData='{"@type":"Event"}' />)

    expect(jsonLd()?.textContent).toBe('{"@type":"Event"}')
    unmount()
    expect(jsonLd()).toBeNull()
  })

  it("none without it", () => {
    render(<Seo title="Akce" />)
    expect(jsonLd()).toBeNull()
  })
})
