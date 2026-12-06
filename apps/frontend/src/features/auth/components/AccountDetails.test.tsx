import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { AccountDetails } from "./AccountDetails"

describe("Přihlašovací údaje on Nastavení (Verča 5. 12.)", () => {
  it("names the nickname, the full name and the e-mail, and where to change them", async () => {
    await renderWithRouter(
      <AccountDetails
        nickname="Petra N."
        name="Petra Nováková"
        email="petra@example.com"
      />,
    )

    const region = screen.getByRole("region", { name: "Přihlašovací údaje" })
    const terms = [...region.querySelectorAll("dt")].map((dt) => dt.textContent)
    const values = [...region.querySelectorAll("dd")].map((dd) => dd.textContent)
    expect(terms).toEqual(["Přezdívka", "Jméno a příjmení", "E-mail"])
    expect(values).toEqual(["Petra N.", "Petra Nováková", "petra@example.com"])
    expect(screen.getByRole("link", { name: "Upravit profil" })).toHaveAttribute(
      "href",
      "/profil/upravit",
    )
  })

  it("shows a dash for a name the account doesn't have (Google without one)", async () => {
    await renderWithRouter(
      <AccountDetails
        nickname="Petra N."
        name=""
        email="petra@example.com"
      />,
    )

    expect(screen.getByText("–")).toBeInTheDocument()
  })
})
