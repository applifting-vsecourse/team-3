import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { SelfProfile } from "@/features/profile/api/profileSchemas"

import { SettingsPage } from "./SettingsPage"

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

/** The path above the page; jsdom shows the phone's arrow bar beside it. */
const profileCrumb = () =>
  within(screen.getByRole("navigation", { name: "Drobečková navigace" })).getByRole("link", {
    name: "Můj profil",
  })

describe("/profil/nastaveni (Verča 5. 12.)", () => {
  it("puts Účet and „E-maily a data“ side by side, and leads back to the profile", async () => {
    await renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <SettingsPage
          viewerId="owner"
          // the auth feature's AccountDetails and AccountForms, which have their own tests
          accountContent={(account) => <p>Účet pro {account.email}</p>}
          otherContent={<p>E-maily a smazání účtu</p>}
        />
      </QueryClientProvider>,
    )

    expect(
      screen.getByRole("heading", { level: 1, name: "Nastavení" }).closest(".on-hero"),
    ).not.toBeNull()
    expect(profileCrumb()).toHaveAttribute("href", "/profil")

    const account = screen.getByRole("region", { name: "Účet" })
    expect(await within(account).findByText("Účet pro jana@example.com")).toBeInTheDocument()
    const other = screen.getByRole("region", { name: "E-maily a data" })
    expect(within(other).getByText("E-maily a smazání účtu")).toBeInTheDocument()
    // two columns from md, one under the other on a phone: deleting the account comes last
    expect(account.parentElement).toHaveClass("md:grid-cols-2")
  })

  it("a failed profile hides only Účet, e-mails and deleting the account stay (QA-A137)", async () => {
    api.get.mockImplementation((path: string) => {
      if (path === "me/profile") return { json: () => Promise.reject(new Error("offline")) }
      throw new Error(`unexpected ${path}`)
    })
    await renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <SettingsPage
          viewerId="owner"
          accountContent={(account) => <p>Účet pro {account.email}</p>}
          otherContent={<p>E-maily a smazání účtu</p>}
        />
      </QueryClientProvider>,
    )

    const account = screen.getByRole("region", { name: "Účet" })
    expect(await within(account).findByRole("alert")).toHaveTextContent(
      "Údaje se nepodařilo načíst.",
    )
    const other = screen.getByRole("region", { name: "E-maily a data" })
    expect(within(other).getByText("E-maily a smazání účtu")).toBeInTheDocument()
  })
})
