import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { LegalLinks } from "./LegalLinks"

describe("LegalLinks (QA-A443)", () => {
  it("leads to the terms and the privacy notice", async () => {
    await renderWithRouter(<LegalLinks />)

    const nav = screen.getByRole("navigation", { name: "Právní informace" })
    expect(within(nav).getByRole("link", { name: "Podmínky používání" })).toHaveAttribute(
      "href",
      "/podminky",
    )
    expect(within(nav).getByRole("link", { name: "Zásady zpracování údajů" })).toHaveAttribute(
      "href",
      "/ochrana-osobnich-udaju",
    )
  })
})
