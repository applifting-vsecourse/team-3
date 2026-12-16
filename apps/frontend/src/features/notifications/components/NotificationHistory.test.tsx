import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { NotificationHistory } from "@/features/notifications/components/NotificationHistory"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const asJson = (body: unknown) => ({
  json: () => Promise.resolve(JSON.parse(JSON.stringify(body))),
})
const created = new Date(Date.now() - 3 * 24 * 60 * 60_000)
const note = (id: string, text: string) => ({
  id,
  type: "friend_accepted",
  text,
  path: "/uzivatele/u7",
  createdAt: created,
  readAt: created,
})

/** The newest page is what `GET /notifications` says; one with `before` is the history. */
const serve = (pages: {
  newest: { items: ReturnType<typeof note>[]; hasMore: boolean }
  history: Record<string, { items: ReturnType<typeof note>[]; hasMore: boolean }>
  /** „Čeká na tebe“ (#596), on the newest page only. */
  waiting?: ReturnType<typeof note>[]
}) =>
  api.get.mockImplementation((_url: string, options?: { searchParams?: { before: string } }) => {
    const before = options?.searchParams?.before
    const page = before ? pages.history[before] : pages.newest
    return asJson({ ...page, unreadCount: 0, waiting: before ? [] : (pages.waiting ?? []) })
  })

const show = () =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NotificationHistory viewerId="jakub" />
    </QueryClientProvider>,
  )

describe("NotificationHistory (#596)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("shows nothing while there is nothing older than the newest 50", async () => {
    serve({ newest: { items: [note("n1", "Nejnovější")], hasMore: false }, history: {} })
    await show()

    await waitFor(() => expect(api.get).toHaveBeenCalled())
    expect(screen.queryByRole("button", { name: "Starší upozornění" })).not.toBeInTheDocument()
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it("asks for the older ones only when the button is pressed, after the last one shown", async () => {
    serve({
      newest: {
        items: [note("n51", "Padesátá"), note("n50", "Poslední z nejnovějších")],
        hasMore: true,
      },
      history: { n50: { items: [note("n49", "Starší jedna")], hasMore: false } },
    })
    await show()

    // why the history ends (Figma C-07, #399)
    expect(await screen.findByText("Po 90 dnech se smažou.")).toBeInTheDocument()
    await userEvent.click(await screen.findByRole("button", { name: "Starší upozornění" }))

    const list = await screen.findByRole("list", { name: /Starší upozornění/ })
    expect(within(list).getByRole("link", { name: /Starší jedna/ })).toBeInTheDocument()
    // and under the open history's heading (C-07h)
    expect(screen.getByText("Po 90 dnech se smažou.")).toBeInTheDocument()
    expect(api.get).toHaveBeenLastCalledWith("notifications", { searchParams: { before: "n50" } })
    // the end: no further button
    expect(screen.queryByRole("button", { name: "Ukázat další" })).not.toBeInTheDocument()
  })

  it("goes on page by page while there are more", async () => {
    serve({
      newest: { items: [note("n3", "Nové")], hasMore: true },
      history: {
        n3: { items: [note("n2", "Druhá stránka")], hasMore: true },
        n2: { items: [note("n1", "Třetí stránka")], hasMore: false },
      },
    })
    await show()
    await userEvent.click(await screen.findByRole("button", { name: "Starší upozornění" }))
    await userEvent.click(await screen.findByRole("button", { name: "Ukázat další" }))

    const list = await screen.findByRole("list", { name: /Starší upozornění/ })
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2))
    expect(within(list).getByRole("link", { name: /Druhá stránka/ })).toBeInTheDocument()
    expect(within(list).getByRole("link", { name: /Třetí stránka/ })).toBeInTheDocument()
  })

  it("a failing history says so and can be tried again", async () => {
    api.get.mockImplementation((_url: string, options?: { searchParams?: { before: string } }) =>
      options?.searchParams
        ? { json: () => Promise.reject(new Error("500")) }
        : asJson({ items: [note("n1", "Nové")], unreadCount: 0, hasMore: true }),
    )
    await show()
    await userEvent.click(await screen.findByRole("button", { name: "Starší upozornění" }))

    expect(await screen.findByText("Starší upozornění se nepodařilo načíst")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Zkusit znovu" })).toBeInTheDocument()
  })

  it("one still waiting stands under „Čeká na tebe“, not again in the history (#596)", async () => {
    const asked = note("n50", "Eva ti posílá žádost o přátelství.")
    serve({
      newest: { items: [note("n1", "Nejnovější")], hasMore: true },
      history: {
        n1: { items: [asked, note("n51", "Starší zpráva")], hasMore: false },
      },
      waiting: [asked],
    })
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Starší upozornění" }))

    const history = await screen.findByRole("list", { name: "Starší upozornění, seznam" })
    expect(within(history).getAllByRole("link")).toHaveLength(1)
    expect(within(history).getByRole("link")).toHaveTextContent("Starší zpráva")
  })
  it("a page of only waiting ones leaves no empty list behind (review #703)", async () => {
    const asked = note("n50", "Eva ti posílá žádost o přátelství.")
    serve({
      newest: { items: [note("n1", "Nejnovější")], hasMore: true },
      history: { n1: { items: [asked], hasMore: false } },
      waiting: [asked],
    })
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Starší upozornění" }))

    expect(await screen.findByRole("heading", { name: "Starší upozornění" })).toBeInTheDocument()
    expect(
      screen.queryByRole("list", { name: "Starší upozornění, seznam" }),
    ).not.toBeInTheDocument()
  })
})
