import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { InterestsDialog } from "@/features/onboarding/components/InterestsDialog/InterestsDialog"
import type { SelfProfile } from "@/features/profile/api/profileSchemas"

import { ProfileEditPage } from "./ProfileEditPage"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), patch: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api, apiErrorCode: () => undefined }))

const profile: SelfProfile = {
  id: "owner",
  name: "Jana Ukázková",
  firstName: "Jana",
  lastName: "Ukázková",
  nickname: "Jana U.",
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
const activities = Array.from({ length: 51 }, (_, index) => ({
  id: `a${index}`,
  slug: `aktivita-${index}`,
  name: `Aktivita ${index}`,
  keywords: [],
}))
const asJson = (body: unknown) => ({ json: () => Promise.resolve(body) })

/** The real dialog in the real page, with so many interests picked already. */
const open = async (picked = 0) => {
  const saved = { ...profile, interests: activities.slice(0, picked) }
  api.get.mockImplementation((path: string) => {
    if (path === "me/profile") return asJson(saved)
    if (path === "localities") return asJson([])
    if (path === "activities") {
      return asJson([{ id: "sport", slug: "sport", name: "Sport", icon: "ball", activities }])
    }
    throw new Error(`unexpected ${path}`)
  })
  api.patch.mockImplementation((_path: string, { json }: { json: { interestIds: string[] } }) =>
    asJson({ ...saved, interests: activities.filter(({ id }) => json.interestIds.includes(id)) }),
  )
  const view = await renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ProfileEditPage
        viewerId="owner"
        onSaved={() => Promise.resolve()}
        interestChoice={(choice) => <InterestsDialog {...choice} />}
      />
    </QueryClientProvider>,
    { url: "/profil/upravit" },
  )
  const edit = await screen.findByRole("button", { name: "Upravit zájmy" })
  await userEvent.click(edit)
  const dialog = await screen.findByRole("dialog", { name: "Zájmy" })
  await userEvent.click(within(dialog).getByRole("button", { name: /^Sport/ }))
  return { ...view, edit, dialog }
}
const activity = (dialog: HTMLElement, index: number) =>
  within(dialog).getByRole("button", { name: `Aktivita ${index}` })
const leave = async () => {
  await userEvent.click(screen.getByRole("link", { name: "Můj profil" }))
  return screen.findByRole("dialog", { name: "Máš neuložené změny" })
}
const saveAndLeave = (question: HTMLElement) =>
  userEvent.click(within(question).getByRole("button", { name: "Uložit a odejít" }))

describe("/profil/upravit: interests picked in the dialog and not saved", () => {
  beforeEach(() => {
    api.get.mockReset()
    api.patch.mockReset()
    // a wide window: the dialog, not the phone's panel
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: !query.includes("reduce"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ["Hotovo", (dialog: HTMLElement) => userEvent.click(within(dialog).getByText("Hotovo"))],
    ["the cross", (dialog: HTMLElement) => userEvent.click(within(dialog).getByText("Zavřít"))],
    ["Esc", () => userEvent.keyboard("{Escape}")],
  ])("%s keeps them unsaved; „Uložit a odejít“ sends them once", async (_how, close) => {
    const { router, edit, dialog } = await open()
    await userEvent.click(activity(dialog, 3))
    await close(dialog)
    await waitFor(() => expect(edit).toHaveFocus())
    expect(api.patch).not.toHaveBeenCalled()

    const question = await leave()
    expect(api.patch).not.toHaveBeenCalled()
    await saveAndLeave(question)

    await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
    expect(api.patch.mock.calls).toEqual([
      ["me/profile", { json: expect.objectContaining({ interestIds: ["a3"] }) as unknown }],
    ])
  })

  it("a refused save keeps them picked, and the next try sends them again", async () => {
    const { router, dialog } = await open()
    await userEvent.click(activity(dialog, 3))
    await userEvent.keyboard("{Escape}")
    api.patch.mockReturnValueOnce({ json: () => Promise.reject(new Error("Server neodpovídá.")) })

    await saveAndLeave(await leave())
    expect(await screen.findByText("Server neodpovídá.")).toBeInTheDocument()
    expect(router.state.location.pathname).toBe("/profil/upravit")
    expect(screen.getByRole("list", { name: "Vybrané zájmy" })).toHaveTextContent("Aktivita 3")

    await saveAndLeave(await leave())
    await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
    expect(
      api.patch.mock.calls.map(
        ([, { json }]: [string, { json: { interestIds: string[] } }]) => json.interestIds,
      ),
    ).toEqual([["a3"], ["a3"]])
  })

  it("„Odejít bez uložení“ sends nothing", async () => {
    const { router, dialog } = await open()
    await userEvent.click(activity(dialog, 3))
    await userEvent.keyboard("{Escape}")

    const question = await leave()
    await userEvent.click(within(question).getByRole("button", { name: "Odejít bez uložení" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
    expect(api.patch).not.toHaveBeenCalled()
  })

  it("at 50 a 51st can't be picked; swapping one sends 50", async () => {
    const { router, dialog } = await open(50)
    await userEvent.click(activity(dialog, 50))
    expect(activity(dialog, 50)).toBeDisabled()

    await userEvent.click(activity(dialog, 0))
    await userEvent.click(activity(dialog, 50))
    await userEvent.keyboard("{Escape}")
    await saveAndLeave(await leave())

    await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
    expect(api.patch).toHaveBeenCalledTimes(1)
    const [, { json }] = api.patch.mock.calls[0] as [string, { json: { interestIds: string[] } }]
    expect(json.interestIds).toHaveLength(50)
    expect(json.interestIds).toContain("a50")
    expect(json.interestIds).not.toContain("a0")
  })
})
