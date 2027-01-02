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

  it("keeps the saved confirmation and profile link until the next edit", async () => {
    await open()
    const back = () => screen.getByRole("link", { name: "Zpět na profil" })
    const save = () => screen.getByRole("button", { name: "Uložit změny" })
    const field = await screen.findByLabelText("Přezdívka")
    expect(save().closest(".sticky")).toBeNull()
    expect(screen.queryByRole("link", { name: "Zpět na profil" })).toBeNull()

    await userEvent.type(field, "X")
    const bar = save().closest(".sticky")
    expect(bar).toHaveAttribute("data-toast-clear")
    expect(bar).toContainElement(back())
    expect(back()).toHaveAttribute("href", "/profil")

    api.patch.mockReturnValue(asJson({ ...profile, nickname: "Jana N.X" }))
    await userEvent.click(save())
    const confirmation = await screen.findByText("Změny jsou uložené")
    expect(confirmation).toHaveAttribute("role", "status")
    expect(bar).toContainElement(confirmation)
    expect(back()).toHaveFocus()
    expect(bar).toContainElement(back())
    expect(screen.queryByRole("button", { name: "Uložit změny" })).toBeNull()

    await userEvent.type(field, "Y")
    expect(screen.queryByText("Změny jsou uložené")).toBeNull()
    expect(bar).toContainElement(save())
    await userEvent.click(back())
    expect(await screen.findByRole("dialog", { name: "Máš neuložené změny" })).toBeVisible()
    expect(api.patch).toHaveBeenCalledTimes(1)
  })

  it("does not move the focus back if the user moved on while saving", async () => {
    let finish!: (value: SelfProfile) => void
    const response = new Promise<SelfProfile>((resolve) => (finish = resolve))
    api.patch.mockReturnValue({ json: () => response })
    await open()
    await userEvent.type(await screen.findByLabelText("Přezdívka"), "X")
    await userEvent.click(screen.getByRole("button", { name: "Uložit změny" }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1))

    const settings = screen.getByRole("link", { name: "Nastavení" })
    settings.focus()
    act(() => finish({ ...profile, nickname: "Jana N.X" }))
    await screen.findByText("Změny jsou uložené")
    expect(settings).toHaveFocus()
  })

  it("goes straight back to the profile from the saved bar without another save", async () => {
    const { router } = await open()
    await userEvent.type(await screen.findByLabelText("Přezdívka"), "X")
    api.patch.mockReturnValue(asJson({ ...profile, nickname: "Jana N.X" }))
    await userEvent.click(screen.getByRole("button", { name: "Uložit změny" }))
    await screen.findByText("Změny jsou uložené")
    await userEvent.click(screen.getByRole("link", { name: "Zpět na profil" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(api.patch).toHaveBeenCalledTimes(1)
  })

  it("leaving while „Uložit změny“ is still saving asks nothing and saves only once", async () => {
    let finish!: (value: SelfProfile) => void
    const response = new Promise<SelfProfile>((resolve) => (finish = resolve))
    api.patch.mockReturnValue({ json: () => response })
    const { router } = await open()
    await userEvent.type(await screen.findByLabelText("Přezdívka"), "X")
    await userEvent.click(screen.getByRole("button", { name: "Uložit změny" }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1))

    await userEvent.click(screen.getByRole("link", { name: "Můj profil" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
    expect(screen.queryByRole("dialog")).toBeNull()

    await act(async () => {
      finish({ ...profile, nickname: profile.nickname + "X" })
      await response
    })
    expect(api.patch).toHaveBeenCalledTimes(1)
    expect(router.state.location.pathname).toBe("/profil")
  })

  it.each(["saved", "failed"])(
    "restores keyboard focus after Enter when the browser drops it (%s)",
    async (result) => {
      let finish!: () => void
      api.patch.mockReturnValue({
        json: () =>
          new Promise((resolve, reject) => {
            finish = () =>
              result === "saved"
                ? resolve({ ...profile, nickname: "Jana N.X" })
                : reject(new Error("Server neodpovídá."))
          }),
      })
      await open()
      const field = await screen.findByLabelText("Přezdívka")
      await userEvent.type(field, "X{Enter}")
      await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1))
      field.blur()
      finish()
      if (result === "saved") {
        await screen.findByText("Změny jsou uložené")
        expect(field).toHaveFocus()
      } else {
        await screen.findByRole("alert")
        expect(screen.getByRole("button", { name: "Uložit změny" })).toHaveFocus()
      }
    },
  )

  it("a failed „Uložit změny“ guards the unsaved changes again", async () => {
    api.patch.mockReturnValue({ json: () => Promise.reject(new Error("Server neodpovídá.")) })
    const { router } = await open()
    await userEvent.type(await screen.findByLabelText("Přezdívka"), "X")
    await userEvent.click(screen.getByRole("button", { name: "Uložit změny" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Server neodpovídá.")

    await userEvent.click(screen.getByRole("link", { name: "Můj profil" }))
    expect(await screen.findByRole("dialog", { name: "Máš neuložené změny" })).toBeVisible()
    expect(router.state.location.pathname).toBe("/profil/upravit")
    expect(api.patch).toHaveBeenCalledTimes(1)
  })

  it.each(["saved", "refused"])(
    "„Uložit a odejít“ covers the bottom menu and waits for the server: %s",
    async (result) => {
      let finish!: () => void
      const response = new Promise<SelfProfile>((resolve, reject) => {
        finish = () => {
          if (result === "saved") resolve({ ...profile, nickname: "Ja" })
          else reject(new Error("Server neodpovídá."))
        }
      })
      api.patch.mockReturnValue({ json: () => response })
      const { router, dialog } = await editAndLeave()
      const button = (name: string) => within(dialog).getByRole("button", { name })
      const overlay = () => document.querySelector("[data-slot=dialog-overlay]")
      expect(button("Uložit a odejít")).toHaveFocus()
      expect(overlay()).toHaveClass("max-md:bottom-16")
      expect(api.patch).not.toHaveBeenCalled()

      await click(dialog, "Uložit a odejít")
      await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1))
      expect(button("Uložit a odejít")).toBeDisabled()
      expect(button("Uložit a odejít").querySelector(".animate-spin")).toBeInTheDocument()
      expect(button("Odejít bez uložení")).toBeDisabled()
      expect(button("Zavřít")).toBeDisabled()
      expect(overlay()).not.toHaveClass("max-md:bottom-16")
      await userEvent.keyboard("{Escape}")
      expect(dialog).toBeVisible()
      expect(router.state.location.pathname).toBe("/profil/upravit")

      act(() => finish())
      await isClosed()
      if (result === "saved") {
        await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
      } else {
        expect(screen.getByRole("alert")).toHaveTextContent("Server neodpovídá.")
        expect(screen.getByLabelText("Přezdívka")).toHaveValue("Ja")
        expect(router.state.location.pathname).toBe("/profil/upravit")
      }
      expect(api.patch).toHaveBeenCalledTimes(1)
    },
  )

  it("a field that isn't right stays without asking the API, in view and with the focus", async () => {
    const { router, dialog } = await editAndLeave("")
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")

    await click(dialog, "Uložit a odejít")

    await isClosed()
    const field = screen.getByLabelText("Přezdívka")
    expect(field).toHaveAttribute("aria-invalid", "true")
    // the middle of the screen: clear of the header and of the bar with „Uložit změny“
    expect(scrollIntoView.mock.contexts).toEqual([field])
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "center" })
    await waitFor(() => expect(field).toHaveFocus())
    scrollIntoView.mockRestore()

    // only after a refused save: the cross sends nobody to the field
    await userEvent.click(screen.getByRole("link", { name: "Můj profil" }))
    await click(await screen.findByRole("dialog"), "Zavřít")
    await isClosed()
    expect(field).not.toHaveFocus()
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
    // differs from the picked file in name, type and size, so a test can tell which one was sent
    const prepared = new File(["the smaller image made of it"], "portrait.webp", {
      type: "image/webp",
    })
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
    const pickAndAsk = async (nickname?: string) => {
      const { router } = await open()
      if (nickname) {
        const field = await screen.findByLabelText("Přezdívka")
        await userEvent.clear(field)
        await userEvent.type(field, nickname)
      }
      await userEvent.upload(await screen.findByLabelText("Soubor profilové fotky"), photo)
      await userEvent.click(screen.getByRole("link", { name: "Můj profil" }))
      const dialog = await screen.findByRole("dialog", { name: "Máš neuložené změny" })
      return { router, dialog }
    }
    const pickAndLeave = async (nickname?: string) => {
      const { router, dialog } = await pickAndAsk(nickname)
      await click(dialog, "Uložit a odejít")
      return router
    }

    it.each([
      { change: "the photo alone", nickname: undefined, saved: "Jana N." },
      { change: "the photo and the nickname", nickname: "Ja", saved: "Ja" },
    ])("„Uložit a odejít“ waits and saves it too: $change", async ({ nickname, saved }) => {
      api.patch.mockReturnValue(asJson({ ...profile, nickname: saved, photoKey: "new" }))
      const router = await pickAndLeave(nickname)
      expect(api.patch).not.toHaveBeenCalled()

      act(() => finish(prepared))

      await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
      expect(api.patch).toHaveBeenCalledExactlyOnceWith("me/profile/details", {
        body: expect.any(FormData) as FormData,
        timeout: expect.any(Number) as number,
      })
      const [, { body }] = api.patch.mock.calls[0] as [string, { body: FormData }]
      const image = body.get("image") as File
      expect([image.name, image.type, image.size]).toEqual([
        prepared.name,
        prepared.type,
        prepared.size,
      ])
      expect(JSON.parse(body.get("profile") as string)).toMatchObject({ nickname: saved })
    })

    it.each(["on the form", "on leaving again"])(
      "a photo refused behind the open dialog is seen before saving the nickname %s",
      async (where) => {
        api.patch.mockReturnValue(asJson({ ...profile, nickname: "Ja" }))
        const { router, dialog } = await pickAndAsk("Ja")

        // The failure arrives while the question covers the form, before the user answers.
        act(() => finish(new File([], "portrait.png", { type: "image/png" })))
        await screen.findByText("Soubor s fotkou je prázdný.")
        await click(dialog, "Uložit a odejít")

        await isClosed()
        expect(api.patch).not.toHaveBeenCalled()
        expect(router.state.location.pathname).toBe("/profil/upravit")
        expect(screen.getByRole("alert")).toHaveTextContent("Soubor s fotkou je prázdný.")
        expect(screen.getByLabelText("Přezdívka")).toHaveValue("Ja")

        if (where === "on the form") {
          await userEvent.click(screen.getByRole("button", { name: "Uložit změny" }))
          expect(await screen.findByText("Změny jsou uložené")).toBeInTheDocument()
        } else {
          await userEvent.click(screen.getByRole("link", { name: "Můj profil" }))
          await click(await screen.findByRole("dialog"), "Uložit a odejít")
          await waitFor(() => expect(router.state.location.pathname).toBe("/profil"))
        }
        expect(api.patch).toHaveBeenCalledTimes(1)
        expect(api.patch.mock.calls[0]).toMatchObject(["me/profile", { json: { nickname: "Ja" } }])
      },
    )

    it("does not bring the saved confirmation back beside a newly rejected photo", async () => {
      await open()
      await userEvent.type(await screen.findByLabelText("Přezdívka"), "X")
      api.patch.mockReturnValue(asJson({ ...profile, nickname: "Jana N.X" }))
      await userEvent.click(screen.getByRole("button", { name: "Uložit změny" }))
      await screen.findByText("Změny jsou uložené")

      await userEvent.upload(screen.getByLabelText("Soubor profilové fotky"), photo)
      act(() => finish(new File([], "portrait.png", { type: "image/png" })))

      await screen.findByText("Soubor s fotkou je prázdný.")
      expect(screen.queryByText("Změny jsou uložené")).toBeNull()
      expect(api.patch).toHaveBeenCalledTimes(1)
    })

    it("a photo refused in the end stays and says why", async () => {
      const router = await pickAndLeave()
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")

      act(() => finish(new File([], "portrait.png", { type: "image/png" })))

      await isClosed()
      const alert = screen.getByRole("alert")
      expect(alert).toHaveTextContent("Soubor s fotkou je prázdný.")
      expect(scrollIntoView.mock.contexts).toEqual([alert])
      scrollIntoView.mockRestore()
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
