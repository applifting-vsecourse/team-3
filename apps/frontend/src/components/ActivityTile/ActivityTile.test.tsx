import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { activityIcon, ActivityTile, CategoryIcon } from "@/components/ActivityTile/ActivityTile"

describe("activityIcon", () => {
  it("gives Fotografie a camera, not the note of „Tvoření a hudba“ (#529)", () => {
    expect(activityIcon({ slug: "fotografie", category: { icon: "music" } })).toBe("camera")
  })

  it("keeps the category's icon for the other activities", () => {
    expect(activityIcon({ slug: "jam-session", category: { icon: "music" } })).toBe("music")
    expect(activityIcon({ slug: "florbal", category: { icon: "ball" } })).toBe("ball")
  })
})

describe("CategoryIcon", () => {
  it("draws the camera", () => {
    const { container } = render(<CategoryIcon icon="camera" />)
    const svg = container.querySelector("svg")
    expect(svg).toHaveClass("lucide-camera")
    expect(svg).toHaveAttribute("aria-hidden")
  })

  it("draws nothing for an unknown icon", () => {
    const { container } = render(<CategoryIcon icon="unknown" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe("ActivityTile", () => {
  it("an activity's tile draws its own icon (#529)", () => {
    const { container } = render(
      <ActivityTile activity={{ slug: "fotografie", category: { icon: "music" } }} />,
    )
    expect(container.querySelector("svg")).toHaveClass("lucide-camera")
  })
})
