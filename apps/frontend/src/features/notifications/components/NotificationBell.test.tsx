import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { NotificationBell } from "@/features/notifications/components/NotificationBell"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const asJson = (body: unknown) => ({
  json: () => Promise.resolve(JSON.parse(JSON.stringify(body))),
})
const cancelled = (id: string, title: string) => ({
  id,
  type: "event_cancelled",
  parts: [
    { text: "Akce ", isStrong: false },
    { text: `„${title}“`, isStrong: true },
    { text: " byla zrušena.", isStrong: false },
  ],
  person: null,
  path: "/akce/e1",
  createdAt: new Date(),
  unreadIds: [id],
})
/** `count`: unread that wait (the bell's number); `unread`: all unread (#596). */
const answer = (count: number, unread = count) =>
  api.get.mockImplementation((path: string) =>
    asJson(
      path === "notifications/unread-count"
        ? { count, unread }
        : {
            items: [cancelled("n1", "Deskovky ve středu")],
            unreadCount: unread,
            waiting: [],
            waitingUnreadCount: count,
          },
    ),
  )

const show = () =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NotificationBell viewerId="jakub" />
    </QueryClientProvider>,
  )

describe("NotificationBell (#86, Figma Zvonek)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.post.mockResolvedValue(undefined)
  })

  it("on a phone leads to /upozorneni, named with how many wait for the user", async () => {
    answer(3)
    await show()

    const link = await screen.findByRole("link", { name: "Upozornění, 3 čekají na tebe" })
    expect(link).toHaveAttribute("href", "/upozorneni")
    expect(link).toHaveTextContent("3")
  })

  it("over 9 the badge says „9+“; without unread there is no number", async () => {
    answer(12)
    const { unmount } = await show()
    expect(
      await screen.findByRole("link", { name: "Upozornění, 12 čeká na tebe" }),
    ).toHaveTextContent("9+")
    unmount()

    answer(0)
    await show()
    expect(await screen.findByRole("link", { name: "Upozornění" })).toHaveTextContent("")
  })

  it("on desktop opens the panel with the list and „Označit vše jako přečtené“", async () => {
    answer(1)
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Upozornění, 1 čeká na tebe" }))

    expect(await screen.findByRole("heading", { name: "Upozornění" })).toBeInTheDocument()
    expect(await screen.findByRole("link", { name: /Deskovky ve středu/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Označit vše jako přečtené" }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("notifications/read-all"))
  })

  it("the panel leads to /upozorneni, where the older ones are, and closes (#596)", async () => {
    answer(1)
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Upozornění, 1 čeká na tebe" }))
    const all = await screen.findByRole("link", { name: /Všechna upozornění/ })
    expect(all).toHaveAttribute("href", "/upozorneni")
    await userEvent.click(all)
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Upozornění" })).toBeNull())
  })

  it("the panel has the ten newest, the page the rest (#794)", async () => {
    api.get.mockImplementation((path: string) =>
      asJson(
        path === "notifications/unread-count"
          ? { count: 0, unread: 0 }
          : {
              items: Array.from({ length: 12 }, (_, i) => cancelled(`n${i}`, `Akce ${i + 1}`)),
              unreadCount: 0,
              hasMore: true,
            },
      ),
    )
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Upozornění" }))

    expect(await screen.findByRole("link", { name: /„Akce 10“/ })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /„Akce 11“/ })).toBeNull()
    expect(screen.queryByRole("button", { name: "Ukázat starší" })).toBeNull()
  })

  it("opening the panel brings the bell's number up to the list's (review #398)", async () => {
    api.get.mockImplementation((path: string) =>
      asJson(
        path === "notifications/unread-count"
          ? { count: 1, unread: 1 }
          : { items: [], unreadCount: 5, waiting: [], waitingUnreadCount: 3 },
      ),
    )
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Upozornění, 1 čeká na tebe" }))

    expect(
      await screen.findByRole("button", { name: "Upozornění, 3 čekají na tebe" }),
    ).toBeInTheDocument()
  })

  it("news alone raises no number, but can still be marked read (#596)", async () => {
    answer(0, 2)
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Upozornění" }))

    expect(
      await screen.findByRole("button", { name: "Označit vše jako přečtené" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Upozornění" })).toHaveTextContent("")
  })

  it("the list isn't asked for until the panel opens", async () => {
    answer(2)
    await show()

    await screen.findByRole("link", { name: "Upozornění, 2 čekají na tebe" })
    expect(api.get).not.toHaveBeenCalledWith("notifications", undefined)
  })
})
