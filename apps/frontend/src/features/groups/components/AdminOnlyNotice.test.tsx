import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { AdminOnlyNotice } from "./AdminOnlyNotice"

describe("AdminOnlyNotice (#529)", () => {
  it("names the page in its H1 and says why in a sentence, with the way back", async () => {
    await renderWithRouter(
      <AdminOnlyNotice
        groupId="g1"
        title="Správa skupiny"
      />,
    )

    expect(screen.getByRole("heading", { level: 1, name: "Správa skupiny" })).toBeInTheDocument()
    expect(screen.getByText("Skupinu může spravovat jen její správce.")).toBeInTheDocument()
    // on the page, not in a card
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Zpět na skupinu" })).toHaveAttribute(
      "href",
      "/skupiny/g1",
    )
  })

  it("without a title adds no H1: editing and a new group event have their band's (review #531)", async () => {
    await renderWithRouter(<AdminOnlyNotice groupId="g1" />)

    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
    expect(screen.getByText("Skupinu může spravovat jen její správce.")).toBeInTheDocument()
  })
})
