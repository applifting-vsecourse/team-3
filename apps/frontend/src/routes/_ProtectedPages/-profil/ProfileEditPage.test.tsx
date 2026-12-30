import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type * as Image from "@/lib/image"
import { renderWithRouter } from "@/test/renderWithRouter"

import type { SelfProfile } from "@/features/profile/api/profileSchemas"

import { ProfileEditPage } from "./ProfileEditPage"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), patch: vi.fn() } }))
const { prepareImage } = vi.hoisted(() => ({ prepareImage: vi.fn() }))
vi.mock("@/lib/image", async (importOriginal) => ({
  ...(await importOriginal<typeof Image>()),
  prepareImage,
}))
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
  api.patch.mockReset()
  api.get.mockImplementation((path: string) => {
    if (path === "me/profile") return asJson(profile)
    if (path === "localities" || path === "activities") return asJson([])
    throw new Error(`unexpected ${path}`)
  })
})

const open = () =>
  renderWithRouter(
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
    { url: "/profil/upravit" },
  )

describe("/profil/upravit (#178, Figma B-06)", () => {
  it("shows Údaje, without the account (Nastavení), and leads back to the profile", async () => {
    await open()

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

describe("/profil/upravit: unsaved changes (#761)", () => {
  const editAndLeave = async (nickname = "Ja") => {
    const { router } = await open()
    const field = await screen.findByLabelText("Přezdívka")
    await userEvent.clear(field)
    if (nickname) await userEvent.type(field, nickname)
    await userEvent.click(screen.getByRole("link", { name: "Můj profil" }))
    const dialog = await screen.findByRole("dialog", { name: "Máš neuložené změny" })
    return { router, dialog }
  }
  const click = (dialog: HTMLElement, name: string) =>
    userEvent.click(within(dialog).getByRole("button", { name }))
  const isClosed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

  it("„Uložit změny“ stays in view once there is something to save, and rests again after", async () => {
    await open()
    const bar = () => screen.getByRole("button", { name: "Uložit změny" }).closest(".sticky")
    const field = await screen.findByLabelText("Přezdívka")
    expect(bar()).toBeNull()

    await userEvent.type(field, "X")
    // a toast goes above it, never over the button
    expect(bar()).toHaveAttribute("data-toast-clear")

    api.patch.mockReturnValue(asJson({ ...profile, nickname: "Jana N.X" }))
    await userEvent.click(screen.getByRole("button", { name: "Uložit změny" }))
    expect(await screen.findByText("Profil je uložený.")).toBeInTheDocument()
    expect(bar()).toBeNull()
  })

  it("„Uložit a odejít“ has the focus, saves and goes on", async () => {
    api.patch.mockReturnValue(asJson({ ...profile, nickname: "Ja" }))
    const { router, dialog } = await editAndLeave()
    expect(within(dialog).getByRole("button", { name: "Uložit a odejít" })).toHaveFocus()
    expect(api.patch).not.toHaveBeenCalled()

    await click(dialog, "Uložit a odejít")

    await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
    expect(api.patch).toHaveBeenCalledTimes(1)
  })

  it("a refused save stays and says why", async () => {
    api.patch.mockReturnValue({ json: () => Promise.reject(new Error("Server neodpovídá.")) })
    const { router, dialog } = await editAndLeave()

    await click(dialog, "Uložit a odejít")

    await isClosed()
    expect(screen.getByRole("alert")).toHaveTextContent("Server neodpovídá.")
    expect(router.state.location.pathname).toBe("/profil/upravit")
  })

  it("a field that isn't right stays without asking the API", async () => {
    const { router, dialog } = await editAndLeave("")

    await click(dialog, "Uložit a odejít")

    await isClosed()
    expect(screen.getByLabelText("Přezdívka")).toHaveAttribute("aria-invalid", "true")
    expect(api.patch).not.toHaveBeenCalled()
    expect(router.state.location.pathname).toBe("/profil/upravit")
  })

  it("the cross keeps the changes, „Odejít bez uložení“ drops them", async () => {
    const { router, dialog } = await editAndLeave()
    expect(within(dialog).queryByRole("button", { name: "Zůstat" })).not.toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Odejít bez uložení" })).toHaveAttribute(
      "data-variant",
      "outline",
    )
    await click(dialog, "Zavřít")
    await isClosed()
    expect(screen.getByLabelText("Přezdívka")).toHaveValue("Ja")

    await userEvent.click(screen.getByRole("link", { name: "Můj profil" }))
    await click(await screen.findByRole("dialog"), "Odejít bez uložení")

    await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
    expect(api.patch).not.toHaveBeenCalled()
  })

  describe("with a picked photo still being made ready", () => {
    const photo = new File(["synthetic image"], "portrait.png", { type: "image/png" })
    let finish: (photo: File) => void
    beforeEach(() => {
      prepareImage.mockImplementation(() => new Promise<File>((resolve) => (finish = resolve)))
      vi.stubGlobal(
        "URL",
        Object.assign(class extends URL {}, {
          createObjectURL: () => "blob://portrait",
          revokeObjectURL: vi.fn(),
        }),
      )
    })
    afterEach(() => vi.unstubAllGlobals())
    const pickAndLeave = async () => {
      const { router } = await open()
      await userEvent.upload(await screen.findByLabelText("Soubor profilové fotky"), photo)
      await userEvent.click(screen.getByRole("link", { name: "Můj profil" }))
      const dialog = await screen.findByRole("dialog", { name: "Máš neuložené změny" })
      await click(dialog, "Uložit a odejít")
      return router
    }

    it("„Uložit a odejít“ waits and saves it too", async () => {
      api.patch.mockReturnValue(asJson({ ...profile, photoKey: "new" }))
      const router = await pickAndLeave()
      expect(api.patch).not.toHaveBeenCalled()

      act(() => finish(photo))

      await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
      expect(api.patch).toHaveBeenCalledExactlyOnceWith("me/profile/details", expect.anything())
    })

    it("a photo refused in the end stays and says why", async () => {
      const router = await pickAndLeave()

      act(() => finish(new File([], "portrait.png", { type: "image/png" })))

      await isClosed()
      expect(screen.getByRole("alert")).toHaveTextContent("Soubor s fotkou je prázdný.")
      expect(api.patch).not.toHaveBeenCalled()
      expect(router.state.location.pathname).toBe("/profil/upravit")
    })

    it("a photo the browser couldn't read and the server refused stays, still unsaved", async () => {
      api.patch.mockReturnValue({
        json: () => Promise.reject(new Error("Fotku se nepodařilo zpracovat.")),
      })
      const router = await pickAndLeave()

      act(() => finish(photo))

      await isClosed()
      expect(await screen.findByText("Fotku se nepodařilo zpracovat.")).toBeInTheDocument()
      expect(router.state.location.pathname).toBe("/profil/upravit")
      expect(screen.getByRole("button", { name: "Vrátit fotku" })).toBeInTheDocument()
    })
  })
})
