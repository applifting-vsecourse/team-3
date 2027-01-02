import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"

import type * as ApiClient from "@/lib/api-client"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"

import { GroupInviteMenu } from "./GroupInviteMenu"

const { api } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn() },
}))
// leaving the page with unsaved text is FormDialog's own test; here there is no router
vi.mock("@/hooks/useConfirmLeave", () => ({
  useConfirmLeave: () => ({ isAsking: false, stay: vi.fn(), leave: vi.fn() }),
}))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api,
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const URL_1 = "https://hobbyhub.test/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa"
const URL_2 = "https://hobbyhub.test/pozvanka-do-skupiny/AQEBAQEBAQEBAQEBAQEBAQ"
const json = (data: unknown) => ({ json: () => Promise.resolve(data) })
const created = (url: string) => ({ url, expiresAt: "2026-12-12T13:30:00.000Z" })

const group = (patch: Partial<GroupDetail> = {}): GroupDetail => ({
  id: "g1",
  name: "Volejbal Letná",
  type: "closed",
  activity: {
    id: "a1",
    slug: "volejbal",
    name: "Volejbal",
    category: { id: "c1", slug: "mic", name: "Míčové", icon: "ball" },
  },
  locality: { id: "l1", slug: "praha-7", name: "Praha 7" },
  memberCount: 3,
  description: null,
  status: "active",
  admins: [],
  viewerMembership: { role: "admin", status: "active" },
  ...patch,
})

const show = ({
  group: shown = group(),
  isOpened = true,
}: { group?: GroupDetail; isOpened?: boolean } = {}) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GroupInviteMenu group={shown} />
    </QueryClientProvider>,
  )
  // it starts closed; most tests are about what it opens
  if (isOpened) fireEvent.click(screen.getByRole("button", { name: "Pozvat do skupiny" }))
}

describe("„Pozvat do skupiny“ in the group's management (#352, #742)", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("starts closed; it opens the three ways, each saying whether the admins approve", async () => {
    const user = userEvent.setup()
    show({ isOpened: false })

    const trigger = screen.getByRole("button", { name: "Pozvat do skupiny" })
    expect(trigger).toHaveAttribute("aria-expanded", "false")
    await user.click(trigger)

    expect(trigger).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("button", { name: /Sdílet stránku skupiny/ })).toHaveTextContent(
      "Kdo stránku otevře, požádá o členství a ty žádost schválíš.",
    )
    expect(screen.getByRole("button", { name: /Odkaz bez schvalování/ })).toHaveTextContent(
      "Přidá se přes něj jeden člověk bez schvalování. Platí 7 dní.",
    )
    expect(screen.getByRole("button", { name: /Pozvánka e-mailem/ })).toBeInTheDocument()
    // nothing is listed, so nothing is loaded (PO 7. 12.)
    expect(api.get).not.toHaveBeenCalled()
  })

  it("closing the second window gives the focus back to „Pozvat do skupiny“", async () => {
    const user = userEvent.setup()
    show()
    await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
    expect(screen.queryByRole("dialog", { name: "Pozvat do skupiny" })).not.toBeInTheDocument()
    const dialog = screen.getByRole("dialog", { name: "Odkaz bez schvalování" })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)

    await user.keyboard("{Escape}")

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Pozvat do skupiny" })).toHaveFocus()
  })

  it("a public group: whoever opens the page joins by themselves", () => {
    show({ group: group({ type: "public" }) })
    expect(screen.getByRole("button", { name: /Sdílet stránku skupiny/ })).toHaveTextContent(
      "Kdo stránku otevře, přidá se sám.",
    )
  })

  it("while the group recruits nobody (#606), sharing its page is gone; the invites stay", () => {
    show({ group: group({ recruitingPaused: true }) })
    expect(screen.queryByRole("button", { name: /Sdílet stránku skupiny/ })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Odkaz bez schvalování/ })).toBeInTheDocument()
  })

  it("„Sdílet stránku skupiny“ copies the group's page without a share sheet", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    show()

    await user.click(screen.getByRole("button", { name: /Sdílet stránku skupiny/ }))

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/skupiny/g1`)
  })

  describe("a link without approval (D-07ld → D-07kd)", () => {
    it("says what it does, creates a one-time link with nothing to choose, ready to copy", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue(json(created(URL_1)))

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
      const dialog = screen.getByRole("dialog", { name: "Odkaz bez schvalování" })
      expect(dialog).toHaveTextContent("Odkaz platí 7 dní a přidá se přes něj jeden člověk.")
      expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument()
      await user.click(within(dialog).getByRole("button", { name: "Vytvořit odkaz" }))

      expect(api.post).toHaveBeenCalledWith("groups/g1/invite-links")
      const ready = await screen.findByRole("dialog", { name: "Odkaz je připravený" })
      expect(within(ready).getByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_1)
      expect(ready).toHaveTextContent("Platí do 12. 12. v 14:30")
    })

    it("„Vytvořit další“ makes a new link for the next person", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValueOnce(json(created(URL_1))).mockReturnValueOnce(json(created(URL_2)))

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
      await user.click(screen.getByRole("button", { name: "Vytvořit odkaz" }))
      const ready = await screen.findByRole("dialog", { name: "Odkaz je připravený" })
      await user.click(within(ready).getByRole("button", { name: "Vytvořit další" }))

      expect(api.post).toHaveBeenCalledTimes(2)
      expect(await within(ready).findByDisplayValue(URL_2)).toBeInTheDocument()
    })

    it("„Vytvořit další“ keeps the link on screen while it runs and when it fails", async () => {
      const user = userEvent.setup()
      show()
      let fail: (error: Error) => void = () => undefined
      api.post.mockReturnValueOnce(json(created(URL_1))).mockReturnValueOnce({
        json: () =>
          new Promise((_, reject) => {
            fail = reject
          }),
      })

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
      await user.click(screen.getByRole("button", { name: "Vytvořit odkaz" }))
      const ready = await screen.findByRole("dialog", { name: "Odkaz je připravený" })
      await user.click(within(ready).getByRole("button", { name: "Vytvořit další" }))

      const creating = within(ready).getByRole("button", { name: "Vytvořit další" })
      expect(creating).toBeDisabled()
      expect(creating.querySelector(".animate-spin")).toBeInTheDocument()
      expect(within(ready).getByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_1)
      fail(new Error("Skupina má 50 nepoužitých odkazů."))
      expect(await within(ready).findByRole("alert")).toHaveTextContent(
        "Skupina má 50 nepoužitých odkazů.",
      )
      expect(within(ready).getByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_1)
    })

    it("copies the link", async () => {
      const user = userEvent.setup()
      const writeText = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
      show()
      api.post.mockReturnValue(json(created(URL_1)))

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
      await user.click(screen.getByRole("button", { name: "Vytvořit odkaz" }))
      await user.click(await screen.findByRole("button", { name: "Kopírovat" }))

      expect(writeText).toHaveBeenCalledWith(URL_1)
      expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
    })

    it("keeps the API's reason when it can't create one", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue({
        json: () => Promise.reject(new Error("Skupina má 50 nepoužitých odkazů.")),
      })

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
      await user.click(screen.getByRole("button", { name: "Vytvořit odkaz" }))

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Skupina má 50 nepoužitých odkazů.",
      )
    })
  })

  describe("an invite by e-mail (D-07id)", () => {
    it("sends one, trimmed, says it is not tied to the address, and stays open for the next", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue(json({ expiresAt: "2026-12-12T13:30:00.000Z" }))

      await user.click(screen.getByRole("button", { name: /Pozvánka e-mailem/ }))
      const dialog = screen.getByRole("dialog", { name: "Pozvánka e-mailem" })
      expect(dialog).toHaveTextContent("Odkaz platí 7 dní a jde použít jednou.")
      await user.type(within(dialog).getByLabelText("E-mail"), " eva@example.cz ")
      await user.click(within(dialog).getByRole("button", { name: "Poslat" }))

      expect(api.post).toHaveBeenCalledWith("groups/g1/email-invites", {
        json: { email: "eva@example.cz" },
      })
      expect(toast.success).toHaveBeenCalledWith("Pozvánka je odeslaná.")
      expect(within(dialog).getByLabelText("E-mail")).toHaveValue("")
      // no list of who was invited (PO 6. 12.)
      expect(within(dialog).queryByText(/Čekající/)).not.toBeInTheDocument()
    })

    it.each([
      ["", "Vyplň e-mail"],
      ["eva@example", "Tohle není platný e-mail"],
    ])("says under the field what is wrong with „%s“ and sends nothing", async (typed, message) => {
      const user = userEvent.setup()
      show()

      await user.click(screen.getByRole("button", { name: /Pozvánka e-mailem/ }))
      const dialog = screen.getByRole("dialog", { name: "Pozvánka e-mailem" })
      const field = within(dialog).getByLabelText("E-mail")
      if (typed) await user.type(field, typed)
      await user.click(within(dialog).getByRole("button", { name: "Poslat" }))

      expect(await within(dialog).findByText(message)).toBeInTheDocument()
      expect(field).toBeInvalid()
      expect(field).toHaveFocus()
      expect(api.post).not.toHaveBeenCalled()
    })

    it("keeps the API's reason when sending fails", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue({
        json: () =>
          Promise.reject(new Error("Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra.")),
      })

      await user.click(screen.getByRole("button", { name: /Pozvánka e-mailem/ }))
      const dialog = screen.getByRole("dialog", { name: "Pozvánka e-mailem" })
      await user.type(within(dialog).getByLabelText("E-mail"), "eva@example.cz")
      await user.click(within(dialog).getByRole("button", { name: "Poslat" }))

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra.",
      )
      // the address is fine, the limit is not about it
      const field = within(dialog).getByLabelText("E-mail")
      expect(field).toBeValid()

      await user.clear(field)
      await user.click(within(dialog).getByRole("button", { name: "Poslat" }))
      expect(await within(dialog).findByText("Vyplň e-mail")).toBeInTheDocument()
      expect(within(dialog).queryByText(/Zkus to zítra/)).not.toBeInTheDocument()
    })
  })
})
