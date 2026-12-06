import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { BandActivity } from "./BandActivity"

const activity = {
  slug: "florbal",
  name: "Florbal",
  category: { name: "Týmové sporty", icon: "volleyball" },
}

describe("BandActivity (#372)", () => {
  it.each([
    ["events", "/akce?aktivita=florbal"],
    ["groups", "/skupiny?aktivita=florbal"],
  ] as const)("leads to the %s of the same activity", async (listOf, href) => {
    await renderWithRouter(
      <BandActivity
        activity={activity}
        listOf={listOf}
      />,
    )

    expect(screen.getByRole("link", { name: /Florbal/ })).toHaveAttribute("href", href)
  })

  it("only shows the activity where no list is asked for", async () => {
    await renderWithRouter(<BandActivity activity={activity} />)

    expect(screen.getByText("Florbal")).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })
})
