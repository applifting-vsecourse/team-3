import { fireEvent, render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { aRecap } from "@/features/recap/lib/aRecap"

import { RecapPhoto } from "./RecapPhoto"

const florbal = aRecap().activities[0]!.activity
const beh = { ...florbal, id: "a2", slug: "beh", name: "Běh" }
const show = (activity: typeof florbal) => (
  <RecapPhoto
    activity={activity}
    sizes="56px"
    className="size-14"
  />
)

describe("RecapPhoto", () => {
  it("puts the icon where the photo didn't load, and only for that activity", () => {
    const { container, rerender } = render(show(florbal))
    fireEvent.error(container.querySelector("img")!)
    expect(container.querySelector("img")).toBeNull()
    expect(container.querySelector("svg")).not.toBeNull()
    expect(container.firstChild).toHaveClass("size-14")

    rerender(show(beh))
    expect(container.querySelector("img")).toHaveAttribute("src", expect.stringContaining("beh"))
  })

  it("has the icon for an activity without a photo", () => {
    const { container } = render(show({ ...florbal, slug: "bez-fotky" }))
    expect(container.querySelector("img")).toBeNull()
    expect(container.querySelector("svg")).not.toBeNull()
  })

  it("keeps that icon dark on the dark ground", () => {
    const { container } = render(
      <RecapPhoto
        activity={{ ...florbal, slug: "bez-fotky" }}
        sizes="100vw"
        isOnHero
      />,
    )
    expect(container.firstChild).toHaveClass("bg-hero-pattern", "text-tile-on-hero")
    expect(container.firstChild).not.toHaveClass("bg-secondary")
  })
})
