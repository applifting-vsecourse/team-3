import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { NotificationList } from "@/features/notifications/components/NotificationList"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const asJson = (body: unknown) => ({
  json: () => Promise.resolve(JSON.parse(JSON.stringify(body))),
})
const created = new Date(Date.now() - 5_000)
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 3_600_000)

const request = {
  id: "n2",
  type: "request_received",
  parts: [
    { text: "Jana Nováková", isStrong: true },
    { text: " se chce zúčastnit akce „", isStrong: false },
    { text: "Deskovky ve středu", isStrong: true },
    { text: "“.", isStrong: false },
  ],
  person: { name: "Jana Nováková", photoKey: null },
  path: "/akce/e1#zadosti",
  createdAt: created,
  unreadIds: ["n2"],
}
const signedUp = {
  id: "n1",
  type: "participant_joined",
  parts: [
    { text: "Petr Malý a Eva Dlouhá", isStrong: true },
    { text: " jdou na akci „", isStrong: false },
    { text: "Florbal", isStrong: true },
    { text: "“.", isStrong: false },
  ],
  person: { name: "Petr Malý", photoKey: null },
  path: "/akce/e2",
  createdAt: created,
  unreadIds: ["n1", "n0"],
}
const plain = (id: string, text: string, createdAt = created) => ({
  id,
  type: "event_changed",
  parts: [{ text, isStrong: true }],
  person: null,
  path: "/akce/e3",
  createdAt,
  unreadIds: [] as string[],
})
const list = (body: object) => asJson({ items: [], unreadCount: 0, ...body })

const show = (props: Partial<React.ComponentProps<typeof NotificationList>> = {}) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NotificationList
        viewerId="jakub"
        {...props}
      />
    </QueryClientProvider>,
  )

describe("NotificationList (#86, #794)", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    api.post.mockResolvedValue(undefined)
  })

  describe("a row", () => {
    it("is one link with the whole sentence; the names are bold, unread is said too", async () => {
      api.get.mockReturnValue(list({ items: [signedUp, plain("n9", "Změna času")] }))
      await show()

      const [unread, read] = await screen.findAllByRole("link")
      expect(unread).toHaveAccessibleName(
        "Nepřečtené: Petr Malý a Eva Dlouhá jdou na akci „Florbal“. teď",
      )
      expect(unread).toHaveAttribute("href", "/akce/e2")
      expect(within(unread!).getByText("Florbal").tagName).toBe("STRONG")
      expect(read).toHaveAccessibleName("Změna času teď")
      expect(screen.queryByRole("button")).toBeNull()
    })

    it("opening it marks read all it holds, closes the panel and leads on", async () => {
      api.get.mockReturnValue(list({ waiting: [request], items: [signedUp] }))
      const onNavigate = vi.fn()
      const { router } = await show({ onNavigate })

      await userEvent.click(await screen.findByRole("link", { name: /Petr Malý/ }))

      expect(api.post).toHaveBeenCalledWith("notifications/read", { json: { ids: ["n1", "n0"] } })
      expect(onNavigate).toHaveBeenCalledOnce()
      await waitFor(() => expect(router.state.location.pathname).toBe("/akce/e2"))
    })

    it("a request leads to where it is decided, with the place on the page", async () => {
      api.get.mockReturnValue(list({ waiting: [request] }))
      const { router } = await show()

      await userEvent.click(await screen.findByRole("link", { name: /Jana Nováková/ }))

      await waitFor(() => expect(router.state.location.pathname).toBe("/akce/e1"))
      expect(router.state.location.hash).toBe("zadosti")
    })

    it("opened in a new tab it is read too, and the browser keeps the link", async () => {
      api.get.mockReturnValue(list({ waiting: [request] }))
      const { router } = await show()
      const link = await screen.findByRole("link", { name: /Jana Nováková/ })
      // one user: the held Ctrl carries over to the click
      const user = userEvent.setup()

      await user.keyboard("{Control>}")
      await user.click(link)
      await user.keyboard("{/Control}")
      expect(api.post).toHaveBeenCalledWith("notifications/read", { json: { ids: ["n2"] } })
      expect(router.state.location.pathname).toBe("/")

      api.post.mockClear()
      await user.pointer({ keys: "[MouseMiddle]", target: link })
      expect(api.post).toHaveBeenCalledWith("notifications/read", { json: { ids: ["n2"] } })
    })

    it("a read one isn't marked again", async () => {
      api.get.mockReturnValue(list({ items: [plain("n9", "Změna času")] }))
      const { router } = await show()

      await userEvent.click(await screen.findByRole("link", { name: /Změna času/ }))

      expect(api.post).not.toHaveBeenCalled()
      await waitFor(() => expect(router.state.location.pathname).toBe("/akce/e3"))
    })

    it("one that leads nowhere is text, not a link", async () => {
      api.get.mockReturnValue(list({ items: [{ ...plain("n9", "Akce skrytá"), path: null }] }))
      await show()

      expect(await screen.findByText("Akce skrytá")).toBeInTheDocument()
      expect(screen.queryByRole("link")).toBeNull()
      expect(document.querySelector(".lucide-chevron-right")).toBeNull()
    })
  })

  describe("the groups", () => {
    it("what waits goes first with its count, the rest by age, empty groups left out", async () => {
      api.get.mockReturnValue(
        list({
          waiting: [request, { ...request, id: "n3", createdAt: daysAgo(40) }],
          items: [signedUp, plain("n5", "Stará změna", daysAgo(30))],
        }),
      )
      await show()

      await screen.findByRole("region", { name: "Čeká na tebe (2)" })
      // under the panel's „Upozornění“ (h2)
      expect(
        screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent),
      ).toEqual(["Čeká na tebe (2)", "Dnes", "Starší"])
      expect(
        within(screen.getByRole("list", { name: "Starší" })).getAllByRole("link"),
      ).toHaveLength(1)
    })

    it("the unread dot is beside news, not under „Čeká na tebe“, where the heading says it", async () => {
      api.get.mockReturnValue(list({ waiting: [request], items: [signedUp] }))
      await show()

      const waiting = await screen.findByRole("link", { name: /^Nepřečtené: Jana/ })
      const news = screen.getByRole("link", { name: /^Nepřečtené: Petr/ })
      expect(waiting.querySelector(".size-2")).toBeNull()
      expect(news.querySelector(".size-2")).not.toBeNull()
      for (const row of [waiting, news]) {
        expect(row.querySelector(".lucide-chevron-right")).not.toBeNull()
      }
    })

    it("on the page they are h2, under its h1", async () => {
      api.get.mockReturnValue(list({ items: [signedUp] }))
      await show({ headingLevel: 2 })

      expect(await screen.findByRole("heading", { name: "Dnes", level: 2 })).toBeInTheDocument()
    })
  })

  describe("older ones", () => {
    const pages = (second: () => unknown) =>
      api.get.mockImplementation((_path: string, options?: unknown) =>
        options ? second() : list({ items: [plain("n9", "Novější")], hasMore: true }),
      )

    it("„Ukázat starší“ adds the next page and puts the focus on its first row", async () => {
      pages(() => list({ items: [plain("n8", "První starší"), plain("n7", "Druhá starší")] }))
      await show()

      await userEvent.click(await screen.findByRole("button", { name: "Ukázat starší" }))

      await waitFor(() => expect(screen.getByRole("link", { name: /První starší/ })).toHaveFocus())
      expect(api.get).toHaveBeenLastCalledWith("notifications", { searchParams: { before: "n9" } })
      expect(screen.getByRole("link", { name: /Novější/ })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Ukázat starší" })).toBeNull()
      expect(screen.getByText("Po 90 dnech se smažou.")).toBeInTheDocument()
    })

    it("when they don't load, the list stays and it can be retried", async () => {
      let isOffline = true
      pages(() =>
        isOffline
          ? { json: () => Promise.reject(new Error("offline")) }
          : list({ items: [plain("n8", "První starší")] }),
      )
      await show()

      const button = await screen.findByRole("button", { name: "Ukázat starší" })
      await userEvent.click(button)
      expect(await screen.findByText("Starší upozornění se nepodařilo načíst")).toBeInTheDocument()
      expect(button).toHaveFocus()
      expect(screen.getByRole("link", { name: /Novější/ })).toBeInTheDocument()

      isOffline = false
      await userEvent.click(button)
      expect(await screen.findByRole("link", { name: /První starší/ })).toBeInTheDocument()
      expect(screen.queryByText("Starší upozornění se nepodařilo načíst")).toBeNull()
    })

    it("something new meanwhile: the list loads again, so a row that moved up isn't missing", async () => {
      let hasNews = false
      api.get.mockImplementation((_path: string, options?: unknown) => {
        const unreadCount = hasNews ? 1 : 0
        if (options) return list({ items: [plain("n8", "První starší")], unreadCount })
        const items = [plain("n9", "Novější")]
        return list({
          items: hasNews ? [signedUp, ...items] : items,
          unreadCount,
          hasMore: true,
        })
      })
      await show()
      const button = await screen.findByRole("button", { name: "Ukázat starší" })

      hasNews = true
      await userEvent.click(button)

      expect(await screen.findByRole("link", { name: /Petr Malý/ })).toBeInTheDocument()
      expect(screen.getByRole("link", { name: /První starší/ })).toBeInTheDocument()
    })

    it("when nothing older is left after all, the focus stays at the list", async () => {
      pages(() => list({}))
      await show()

      await userEvent.click(await screen.findByRole("button", { name: "Ukázat starší" }))

      await waitFor(() => expect(screen.queryByRole("button")).toBeNull())
      const row = screen.getByRole("link", { name: /Novější/ })
      await waitFor(() => expect(row.closest("[tabindex='-1']")).toHaveFocus())
    })
  })

  it("nothing yet: says what would be here", async () => {
    api.get.mockReturnValue(list({}))
    await show()

    expect(await screen.findByText("Zatím tu nic není")).toBeInTheDocument()
    expect(
      screen.getByText("Až se u tvých akcí, skupin nebo přátel něco stane, dáme ti vědět."),
    ).toBeInTheDocument()
  })

  it("an error says so and can be retried", async () => {
    api.get.mockReturnValueOnce({ json: () => Promise.reject(new Error("offline")) })
    api.get.mockReturnValue(list({ items: [signedUp] }))
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Zkusit znovu" }))

    expect(await screen.findByRole("list", { name: "Dnes" })).toBeInTheDocument()
  })
})
