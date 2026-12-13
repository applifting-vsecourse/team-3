import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import type * as ApiClient from "@/lib/api-client"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { GroupInviteMenu } from "@/features/groups/components/GroupInviteMenu"

const { api } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api,
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const NOW = new Date("2026-12-05T12:00:00.000Z")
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
const waiting = { id: "i1", email: "eva@example.cz", expiresAt: "2026-12-19T12:00:00.000Z" }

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

const show = (
  { links = [], emails = [] }: { links?: unknown[]; emails?: unknown[] } = {},
  { group: shown = group(), isOpened = true }: { group?: GroupDetail; isOpened?: boolean } = {},
) => {
  api.get.mockImplementation((path: string) =>
    json(path.endsWith("/email-invites") ? { invites: emails } : { links }),
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GroupInviteMenu group={shown} />
    </QueryClientProvider>,
  )
  // it starts closed; most tests are about what it opens
  if (isOpened) fireEvent.click(screen.getByRole("button", { name: "Pozvat do skupiny" }))
}

describe("„Pozvat do skupiny“ in the group's management (#352)", () => {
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

  // the fixtures' links and invites expire on fixed days: every test runs on NOW, not on the
  // day it happens to run (the counts went wrong on 12. 12. 2026, when the link expired)
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("starts closed; it opens the three ways, each saying whether the admins approve", async () => {
    const user = userEvent.setup()
    show({}, { isOpened: false })

    const trigger = screen.getByRole("button", { name: "Pozvat do skupiny" })
    expect(trigger).toHaveAttribute("aria-expanded", "false")
    await user.click(trigger)

    expect(trigger).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("button", { name: /Sdílet stránku skupiny/ })).toHaveTextContent(
      "Kdo stránku otevře, požádá o členství a ty žádost schválíš.",
    )
    expect(screen.getByRole("button", { name: /Odkaz bez schvalování/ })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Osobní pozvánka e-mailem/ })).toBeInTheDocument()
  })

  it("a public group: whoever opens the page joins by themselves", () => {
    show({}, { group: group({ type: "public" }) })
    expect(screen.getByRole("button", { name: /Sdílet stránku skupiny/ })).toHaveTextContent(
      "Kdo stránku otevře, přidá se sám.",
    )
  })

  it("while the group recruits nobody (#606), sharing its page is gone; the invites stay", () => {
    show({}, { group: group({ recruitingPaused: true }) })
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

  it("shows how many links work and invites wait", async () => {
    show({ links: [link(), link({ id: "l2" })], emails: [waiting] })
    expect(await screen.findByText("2 aktivní")).toBeInTheDocument()
    expect(await screen.findByText("1 čeká")).toBeInTheDocument()
  })

  describe("links without approval (D-07ld)", () => {
    it("lists every admin's links, the soonest to expire first, with a countdown in its last day", async () => {
      const user = userEvent.setup()
      show({
        links: [
          link(),
          link({
            id: "l2",
            url: URL_2,
            expiresAt: "2026-12-05T12:25:00.000Z",
            createdBy: { id: "u-eva", nickname: "Eva K." },
            maxUses: 5,
            useCount: 1,
          }),
        ],
      })

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
      const dialog = screen.getByRole("dialog", { name: "Odkaz bez schvalování" })
      expect(await within(dialog).findByText("Aktivní odkazy (2)")).toBeInTheDocument()
      const labels = within(dialog)
        .getAllByText(/ · /)
        .map((node) => node.textContent)
      expect(labels).toEqual([
        "Eva K. · Vyprší za 25 min · Využito 1 z 5 míst",
        "Jana N. · Platí do 12. 12. v 18:00 · Využito 3 z 10 míst",
      ])
    })

    it("an expired link isn't listed even before the list refreshes", async () => {
      const user = userEvent.setup()
      show({ links: [link({ expiresAt: "2026-12-05T11:59:00.000Z" })] })

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))

      expect(await screen.findByText("Zatím tu není žádný aktivní odkaz.")).toBeInTheDocument()
    })

    it("creates a link for the hours and people typed, then shows it ready to copy", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue(json(link({ useCount: 0, maxUses: 1, url: URL_2 })))

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
      await user.click(
        within(screen.getByRole("dialog")).getByRole("button", { name: "Vytvořit odkaz" }),
      )
      const dialog = screen.getByRole("dialog", { name: "Vytvořit odkaz" })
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
      const ready = await screen.findByRole("dialog", { name: "Odkaz je připravený" })
      expect(within(ready).getByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_2)
      expect(within(ready).getByText(/přidá se přes něj nejvýš 1 člověk/)).toBeInTheDocument()
    })

    it("says what is out of range and sends nothing", async () => {
      const user = userEvent.setup()
      show()

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
      await user.click(
        within(screen.getByRole("dialog")).getByRole("button", { name: "Vytvořit odkaz" }),
      )
      const dialog = screen.getByRole("dialog", { name: "Vytvořit odkaz" })
      const amount = within(dialog).getByLabelText("Platnost")
      await user.clear(amount)
      await user.type(amount, "20")
      await user.click(within(dialog).getByRole("button", { name: "Vytvořit odkaz" }))

      expect(within(dialog).getByText("Zadej celé číslo: 1 hodina až 14 dní.")).toBeInTheDocument()
      expect(api.post).not.toHaveBeenCalled()
    })

    it("revokes one link after a confirmation", async () => {
      const user = userEvent.setup()
      show({ links: [link()] })
      api.delete.mockResolvedValue(undefined)

      await user.click(screen.getByRole("button", { name: /Odkaz bez schvalování/ }))
      await user.click(await screen.findByRole("button", { name: /^Zneplatnit odkaz: Jana N\./ }))
      const confirm = screen.getByRole("dialog", { name: "Zneplatnit odkaz?" })
      expect(
        within(confirm).getByText(/Přes odkaz od Jana N\. se už nikdo nepřidá/),
      ).toBeInTheDocument()
      await user.click(within(confirm).getByRole("button", { name: "Zneplatnit odkaz" }))

      expect(api.delete).toHaveBeenCalledWith("groups/g1/invite-links/l1")
      expect(toast.success).toHaveBeenCalledWith("Odkaz už neplatí.")
    })
  })

  describe("personal invites (D-07id)", () => {
    it("sends one, trimmed, and stays open for the next", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue(json(waiting))

      await user.click(screen.getByRole("button", { name: /Osobní pozvánka e-mailem/ }))
      const dialog = screen.getByRole("dialog", { name: "Osobní pozvánka e-mailem" })
      await user.type(within(dialog).getByLabelText("E-mail"), " eva@example.cz ")
      await user.click(within(dialog).getByRole("button", { name: "Poslat" }))

      expect(api.post).toHaveBeenCalledWith("groups/g1/email-invites", {
        json: { email: "eva@example.cz" },
      })
      expect(toast.success).toHaveBeenCalledWith("Pozvánka je odeslaná.")
      expect(within(dialog).getByLabelText("E-mail")).toHaveValue("")
    })

    it("lists the waiting ones and revokes one", async () => {
      const user = userEvent.setup()
      show({ emails: [waiting] })
      api.delete.mockResolvedValue(undefined)

      await user.click(screen.getByRole("button", { name: /Osobní pozvánka e-mailem/ }))
      const dialog = screen.getByRole("dialog", { name: "Osobní pozvánka e-mailem" })
      expect(await within(dialog).findByText("Čekající pozvánky (1)")).toBeInTheDocument()
      await user.click(
        within(dialog).getByRole("button", { name: "Zrušit pozvánku pro eva@example.cz" }),
      )

      expect(api.delete).toHaveBeenCalledWith("groups/g1/email-invites/i1")
      expect(toast.success).toHaveBeenCalledWith("Pozvánka je zrušená.")
    })

    it("keeps the API's reason when sending fails", async () => {
      const user = userEvent.setup()
      show()
      api.post.mockReturnValue({
        json: () =>
          Promise.reject(new Error("Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra.")),
      })

      await user.click(screen.getByRole("button", { name: /Osobní pozvánka e-mailem/ }))
      const dialog = screen.getByRole("dialog", { name: "Osobní pozvánka e-mailem" })
      await user.type(within(dialog).getByLabelText("E-mail"), "eva@example.cz")
      await user.click(within(dialog).getByRole("button", { name: "Poslat" }))

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra.",
      )
    })
  })
})
