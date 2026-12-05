import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import type * as ApiClient from "@/lib/api-client"

import { GroupInviteLinkSection } from "@/features/groups/components/GroupInviteLinkSection"

const { api } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api,
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const URL_1 = "https://hobbyhub.test/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa"
const URL_2 = "https://hobbyhub.test/pozvanka-do-skupiny/AQEBAQEBAQEBAQEBAQEBAQ"
const json = (data: unknown) => ({ json: () => Promise.resolve(data) })
const link = (patch: Record<string, unknown> = {}) => ({
  id: "l1",
  code: "q3Zr1hXkE0bLw9yT2vNcAa",
  url: URL_1,
  expiresAt: "2026-12-12T17:00:00.000Z",
  maxUses: 10,
  useCount: 3,
  createdBy: { id: "u-jana", nickname: "Jana N." },
  ...patch,
})
const waiting = {
  id: "i1",
  email: "eva@example.cz",
  expiresAt: "2026-12-19T12:00:00.000Z",
}

const show = (links: unknown[] = [], emails: unknown[] = []) => {
  api.get.mockImplementation((path: string) =>
    json(path.endsWith("/email-invites") ? { invites: emails } : { links }),
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GroupInviteLinkSection
        groupId="g1"
        groupName="Volejbal Letná"
        isClosed
      />
    </QueryClientProvider>,
  )
}

describe("„Pozvánka bez schvalování“ in the group's management (#352)", () => {
  beforeAll(() => {
    // jsdom lacks what Radix Select calls when it opens (the unit: hodin / dní)
    for (const [name, value] of Object.entries({
      hasPointerCapture: (): boolean => false,
      releasePointerCapture: (): void => undefined,
      scrollIntoView: (): void => undefined,
    })) {
      if (!(name in Element.prototype)) {
        Object.defineProperty(Element.prototype, name, { value, configurable: true })
      }
    }
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  describe("shared links", () => {
    it("says a forwarded link lets anyone in; the choices wait in the dialog", async () => {
      show()

      expect(
        screen.getByText(
          "Přidá se přes něj každý, kdo ho dostane, i přeposlaný. Proto platí jen omezenou dobu a pro omezený počet lidí.",
        ),
      ).toBeInTheDocument()
      expect(await screen.findByRole("button", { name: "Vytvořit odkaz" })).toBeInTheDocument()
      expect(screen.queryByLabelText("Kolik lidí se přes odkaz přidá")).not.toBeInTheDocument()
    })

    it("creates a link for the hours and people typed", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue(json(link({ useCount: 0, maxUses: 1 })))

      await user.click(screen.getByRole("button", { name: "Vytvořit odkaz" }))
      const dialog = screen.getByRole("dialog", { name: "Vytvořit odkaz" })
      expect(
        within(dialog).getByText("Ostatní odkazy platí dál.", { exact: false }),
      ).toBeInTheDocument()
      const amount = within(dialog).getByLabelText("Platnost")
      await user.clear(amount)
      await user.type(amount, "3")
      await user.click(within(dialog).getByRole("combobox", { name: "Jednotka" }))
      await user.click(screen.getByRole("option", { name: "hodin" }))
      const uses = within(dialog).getByLabelText("Kolik lidí se přes odkaz přidá")
      await user.clear(uses)
      await user.type(uses, "1")
      await user.click(within(dialog).getByRole("button", { name: "Vytvořit odkaz" }))

      expect(api.post).toHaveBeenCalledWith("groups/g1/invite-links", {
        json: { validHours: 3, maxUses: 1 },
      })
      expect(toast.success).toHaveBeenCalledWith("Odkaz je připravený.")
    })

    it("says what is out of range and sends nothing", async () => {
      const user = userEvent.setup()
      show()

      await user.click(screen.getByRole("button", { name: "Vytvořit odkaz" }))
      const dialog = screen.getByRole("dialog", { name: "Vytvořit odkaz" })
      const amount = within(dialog).getByLabelText("Platnost")
      await user.clear(amount)
      await user.type(amount, "20")
      const uses = within(dialog).getByLabelText("Kolik lidí se přes odkaz přidá")
      await user.clear(uses)
      await user.type(uses, "100")
      await user.click(within(dialog).getByRole("button", { name: "Vytvořit odkaz" }))

      expect(within(dialog).getByText("Zadej celé číslo: 1 hodina až 14 dní.")).toBeInTheDocument()
      expect(within(dialog).getByText("Zadej celé číslo od 1 do 50.")).toBeInTheDocument()
      expect(uses).toHaveAttribute("aria-invalid", "true")
      expect(api.post).not.toHaveBeenCalled()
    })

    it("lists every admin's links: whose, until when, how full; copies one", async () => {
      const user = userEvent.setup()
      const writeText = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
      show([
        link(),
        link({ id: "l2", url: URL_2, createdBy: { id: "u-petr", nickname: "Petr H." } }),
      ])

      expect(await screen.findByText("Aktivní odkazy (2)")).toBeInTheDocument()
      expect(screen.getByText("Jana N.")).toBeInTheDocument()
      expect(screen.getByText("Petr H.")).toBeInTheDocument()
      expect(
        screen.getAllByText("· Platí do 12. 12. v 18:00 · Využito 3 z 10 míst", { exact: false }),
      ).toHaveLength(2)
      await user.click(screen.getAllByRole("button", { name: "Kopírovat" })[1]!)

      expect(writeText).toHaveBeenCalledWith(URL_2)
    })

    it("revokes one link after a confirmation; the others stay", async () => {
      const user = userEvent.setup()
      show([link(), link({ id: "l2", url: URL_2 })])
      api.delete.mockResolvedValue(undefined)

      const [first] = await screen.findAllByRole("button", { name: /^Zneplatnit odkaz/ })
      await user.click(first!)
      const dialog = screen.getByRole("dialog", { name: "Zneplatnit odkaz?" })
      expect(
        within(dialog).getByText("Ostatní odkazy a osobní pozvánky platí dál.", { exact: false }),
      ).toBeInTheDocument()
      await user.click(within(dialog).getByRole("button", { name: "Zneplatnit odkaz" }))

      expect(api.delete).toHaveBeenCalledWith("groups/g1/invite-links/l1")
      expect(toast.success).toHaveBeenCalledWith("Odkaz už neplatí.")
    })
  })

  describe("personal invites by e-mail", () => {
    it("say they work once and only for the address", () => {
      show()
      expect(
        screen.getByText(
          "Pozvánka platí jen pro adresu, na kterou ji pošleš, a jde použít jednou. Přeposlaná nikoho dalšího nepustí.",
        ),
      ).toBeInTheDocument()
    })

    it("sends one, trimmed", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue(json(waiting))

      await user.click(screen.getByRole("button", { name: "Poslat pozvánku e-mailem" }))
      const dialog = screen.getByRole("dialog", { name: "Poslat pozvánku e-mailem" })
      await user.type(within(dialog).getByLabelText("E-mail"), " eva@example.cz ")
      await user.click(within(dialog).getByRole("button", { name: "Poslat pozvánku" }))

      expect(api.post).toHaveBeenCalledWith("groups/g1/email-invites", {
        json: { email: "eva@example.cz" },
      })
      expect(toast.success).toHaveBeenCalledWith("Pozvánka je odeslaná.")
    })

    it("keeps the dialog open with the API's reason when sending fails", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue({
        json: () =>
          Promise.reject(new Error("Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra.")),
      })

      await user.click(screen.getByRole("button", { name: "Poslat pozvánku e-mailem" }))
      const dialog = screen.getByRole("dialog", { name: "Poslat pozvánku e-mailem" })
      await user.type(within(dialog).getByLabelText("E-mail"), "eva@example.cz")
      await user.click(within(dialog).getByRole("button", { name: "Poslat pozvánku" }))

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra.",
      )
    })

    it("lists the waiting ones and revokes one", async () => {
      const user = userEvent.setup()
      show([], [waiting])
      api.delete.mockResolvedValue(undefined)

      expect(await screen.findByText("Čekají na přijetí (1)")).toBeInTheDocument()
      expect(screen.getByText("eva@example.cz")).toBeInTheDocument()
      await user.click(screen.getByRole("button", { name: "Zrušit pozvánku pro eva@example.cz" }))

      expect(api.delete).toHaveBeenCalledWith("groups/g1/email-invites/i1")
      expect(toast.success).toHaveBeenCalledWith("Pozvánka je zrušená.")
    })
  })
})
