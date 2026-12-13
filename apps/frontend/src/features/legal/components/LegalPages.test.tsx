import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PrivacyNotice } from "@/features/legal/components/PrivacyNotice"
import { TermsOfUse } from "@/features/legal/components/TermsOfUse"

describe("the pages behind the sign-up's consents (#153)", () => {
  it.each([
    [
      "Podmínky užívání",
      <TermsOfUse key="terms" />,
      "Zpracování osobních údajů",
      "/ochrana-osobnich-udaju",
    ],
    ["Zpracování osobních údajů", <PrivacyNotice key="privacy" />, "Podmínky užívání", "/podminky"],
  ])(
    "%s: says it's a student project at VŠE and links the other page",
    async (title, page, other, href) => {
      await renderWithRouter(page)

      expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument()
      expect(screen.getByText(/studentský projekt/)).toHaveTextContent(
        "Vysoké škole ekonomické v Praze (VŠE)",
      )
      // no company is made up behind it: no registration number, no seat
      expect(document.body).not.toHaveTextContent(/IČO|IČ:|s\.r\.o\.|a\.s\./)
      expect(screen.getByRole("link", { name: other })).toHaveAttribute("href", href)
    },
  )

  // review #611, #654: the export and the deletion are in Nastavení, not in the profile's edit
  it("sends each right where it really is", async () => {
    await renderWithRouter(<PrivacyNotice />)

    // the e-mail is changed only in Nastavení (QA-A138)
    expect(
      screen.getByText(/e-mail a heslo změníš, údaje stáhneš a účet smažeš v/),
    ).toBeInTheDocument()

    expect(screen.getByRole("link", { name: "úpravě profilu" })).toHaveAttribute(
      "href",
      "/profil/upravit",
    )
    expect(screen.getByRole("link", { name: "Nastavení" })).toHaveAttribute(
      "href",
      "/profil/nastaveni",
    )
  })

  // #370: opened from the sign-up's consent in a new tab, without history
  it.each([<TermsOfUse key="terms" />, <PrivacyNotice key="privacy" />])(
    "has a way back",
    async (page) => {
      await renderWithRouter(page)

      expect(screen.getByRole("link", { name: "Úvod" })).toHaveAttribute("href", "/")
    },
  )
})
