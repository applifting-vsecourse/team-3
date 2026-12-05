import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"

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
const invite = (patch: Record<string, unknown> = {}) => ({
  code: "q3Zr1hXkE0bLw9yT2vNcAa",
  url: URL_1,
  expiresAt: "2026-12-12T12:00:00.000Z",
  isExpired: false,
  maxUses: 10,
  useCount: 3,
  isUsedUp: false,
  ...patch,
})
const waiting = {
  id: "i1",
  email: "eva@example.cz",
  expiresAt: "2026-12-19T12:00:00.000Z",
}

const show = (current: unknown, emails: unknown[] = []) => {
  api.get.mockImplementation((path: string) =>
    json(path.endsWith("/emails") ? { invites: emails } : { invite: current }),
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
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  describe("the shared link", () => {
    it("says a forwarded link lets anyone in, and creates one for the days and people chosen", async () => {
      const user = userEvent.setup()
      show(null)
      api.post.mockReturnValue(json(invite({ useCount: 0, maxUses: 5 })))

      expect(
        screen.getByText(
          "Přidá se přes něj každý, kdo ho dostane, i přeposlaný. Proto platí jen omezenou dobu a pro omezený počet lidí.",
        ),
      ).toBeInTheDocument()
      // the defaults: a week, ten people
      expect(await screen.findByRole("radio", { name: "7 dní" })).toBeChecked()
      expect(screen.getByRole("radio", { name: "Nejvýš 10 lidí" })).toBeChecked()
      await user.click(screen.getByRole("radio", { name: "1 den" }))
      await user.click(screen.getByRole("radio", { name: "Nejvýš 5 lidí" }))
      await user.click(screen.getByRole("button", { name: "Vytvořit odkaz" }))

      expect(api.post).toHaveBeenCalledWith("groups/g1/invite", {
        json: { validDays: 1, maxUses: 5 },
      })
      expect(await screen.findByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_1)
      expect(screen.getByText("Platí do 12. 12. · Využito 0 z 5 míst")).toBeInTheDocument()
    })

    it("shows the link, until when, how many places are gone, and copies it", async () => {
      const user = userEvent.setup()
      const writeText = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
      show(invite())

      expect(await screen.findByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_1)
      expect(screen.getByText("Platí do 12. 12. · Využito 3 z 10 míst")).toBeInTheDocument()
      await user.click(screen.getByRole("button", { name: "Kopírovat" }))

      expect(writeText).toHaveBeenCalledWith(URL_1)
      expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
    })

    it.each([
      [{ isExpired: true }, "Poslední odkaz vypršel, vytvoř nový."],
      [
        { isUsedUp: true, useCount: 10 },
        "Přes poslední odkaz se přidal plný počet lidí, vytvoř nový.",
      ],
    ])("an expired or used-up link offers a new one instead of copying it", async (patch, text) => {
      show(invite(patch))

      expect(await screen.findByText(text)).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Vytvořit nový odkaz" })).toBeInTheDocument()
      expect(screen.queryByLabelText("Odkaz s pozvánkou")).not.toBeInTheDocument()
    })

    it("a new link replaces the old after a confirmation, with its own choices", async () => {
      const user = userEvent.setup()
      show(invite())
      api.post.mockReturnValue(json(invite({ code: "AQEBAQEBAQEBAQEBAQEBAQ", url: URL_2 })))

      await user.click(await screen.findByRole("button", { name: "Vytvořit nový odkaz" }))
      const dialog = screen.getByRole("dialog", { name: "Vytvořit nový odkaz?" })
      await user.click(within(dialog).getByRole("radio", { name: "14 dní" }))
      await user.click(within(dialog).getByRole("button", { name: "Vytvořit nový odkaz" }))

      expect(api.post).toHaveBeenCalledWith("groups/g1/invite", {
        json: { validDays: 14, maxUses: 10 },
      })
      expect(await screen.findByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_2)
      expect(toast.success).toHaveBeenCalledWith("Nový odkaz je připravený.")
    })

    it("revokes the link after a confirmation", async () => {
      const user = userEvent.setup()
      show(invite())
      api.delete.mockResolvedValue(undefined)

      await user.click(await screen.findByRole("button", { name: "Zneplatnit" }))
      const dialog = screen.getByRole("dialog", { name: "Zneplatnit odkaz?" })
      await user.click(within(dialog).getByRole("button", { name: "Zneplatnit odkaz" }))

      expect(api.delete).toHaveBeenCalledWith("groups/g1/invite")
      expect(await screen.findByRole("button", { name: "Vytvořit odkaz" })).toBeInTheDocument()
    })
  })

  describe("personal invites by e-mail", () => {
    it("say they work once and only for the address, also without a shared link", () => {
      show(null)
      expect(
        screen.getByText(
          "Pozvánka platí jen pro adresu, na kterou ji pošleš, a jde použít jednou. Přeposlaná nikoho dalšího nepustí.",
        ),
      ).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Poslat pozvánku e-mailem" })).toBeInTheDocument()
    })

    it("sends one, trimmed", async () => {
      const user = userEvent.setup()
      show(null)
      api.post.mockReturnValue(json(waiting))

      await user.click(screen.getByRole("button", { name: "Poslat pozvánku e-mailem" }))
      const dialog = screen.getByRole("dialog", { name: "Poslat pozvánku e-mailem" })
      await user.type(within(dialog).getByLabelText("E-mail"), " eva@example.cz ")
      await user.click(within(dialog).getByRole("button", { name: "Poslat pozvánku" }))

      expect(api.post).toHaveBeenCalledWith("groups/g1/invite/email", {
        json: { email: "eva@example.cz" },
      })
      expect(toast.success).toHaveBeenCalledWith("Pozvánka je odeslaná.")
    })

    it("keeps the dialog open with the API's reason when sending fails", async () => {
      const user = userEvent.setup()
      show(null)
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
      show(null, [waiting])
      api.delete.mockResolvedValue(undefined)

      expect(await screen.findByText("Čekají na přijetí (1)")).toBeInTheDocument()
      expect(screen.getByText("eva@example.cz")).toBeInTheDocument()
      expect(screen.getByText("Platí do 19. 12.")).toBeInTheDocument()
      await user.click(screen.getByRole("button", { name: "Zrušit pozvánku pro eva@example.cz" }))

      expect(api.delete).toHaveBeenCalledWith("groups/g1/invite/emails/i1")
      expect(toast.success).toHaveBeenCalledWith("Pozvánka je zrušená.")
    })
  })
})
