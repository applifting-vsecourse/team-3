import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { SelfProfile } from "@/features/profile/api/profileSchemas"

import { ProfileEditPage } from "./ProfileEditPage"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api, apiErrorCode: () => undefined }))

const profile: SelfProfile = {
  id: "owner",
  name: "Jana Nová",
  firstName: "Jana",
  lastName: "Nová",
  nickname: "Jana N.",
  email: "jana@example.com",
  emailVerified: true,
  hasPassword: true,
  bio: null,
  photoKey: null,
  visibility: { photo: "everyone", bio: "everyone", pastEvents: "friends" },
  partnerDiscoverable: true,
  homeLocality: null,
  interests: [],
}
const asJson = (body: unknown) => ({ json: () => Promise.resolve(body) })

beforeEach(() => {
  api.get.mockReset()
  api.get.mockImplementation((path: string) => {
    if (path === "me/profile") return asJson(profile)
    if (path === "localities" || path === "activities") return asJson([])
    throw new Error(`unexpected ${path}`)
  })
})

describe("/profil/upravit (#178, Figma B-06)", () => {
  it("shows Údaje, without the account (Nastavení), and leads back to the profile", async () => {
    await renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ProfileEditPage
          viewerId="owner"
          onSaved={() => Promise.resolve()}
          // the onboarding's InterestPicker, which has its own tests
          interestChoice={() => <p>Výběr zájmů</p>}
        />
      </QueryClientProvider>,
    )

    // the band with the way back (DESIGN.md › Layout)
    expect(
      screen.getByRole("heading", { level: 1, name: "Upravit profil" }).closest(".on-hero"),
    ).not.toBeNull()
    expect(screen.getByRole("link", { name: "Můj profil" })).toHaveAttribute("href", "/profil")
    // older e-mails' „Nastavení e-mailů“ lands here: the way on to them (QA-A134)
    expect(screen.getByRole("link", { name: "Nastavení" })).toHaveAttribute(
      "href",
      "/profil/nastaveni",
    )

    const details = await screen.findByRole("region", { name: "Údaje" })
    expect(await within(details).findByLabelText("Jméno")).toHaveValue("Jana")
    expect(within(details).getByRole("button", { name: "Uložit změny" })).toBeInTheDocument()
    // PO 29. 11.: under Údaje, its own switch that saves at once, after the form's button
    const visibility = within(details).getByRole("switch", { name: "Ukazovat mě v Najdi parťáka" })
    expect(visibility).toBeChecked()
    expect(
      within(details)
        .getByRole("button", { name: "Uložit změny" })
        .compareDocumentPosition(visibility) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // Verča 5. 12.: the password, the e-mail and the data are on /profil/nastaveni
    expect(screen.queryByRole("region", { name: "Účet" })).toBeNull()
  })
})
