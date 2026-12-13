import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { FriendLists } from "@/features/friends/api/friendsSchemas"
import { FriendsPreview } from "@/features/friends/components/FriendsPreview"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const person = (n: number) => ({
  id: `p${n}`,
  nickname: `Člověk ${n}`,
  fullName: null,
  interests: [],
})
const request = (n: number) => ({
  person: person(n),
  requestedAt: new Date(`2026-11-1${n}T10:00:00Z`),
})
const lists = (changes: Partial<FriendLists> = {}): FriendLists => ({
  friends: [],
  incoming: [],
  outgoing: [],
  ...changes,
})

const show = (data: FriendLists, actions?: ReactNode) => {
  api.get.mockReturnValue({ json: () => Promise.resolve(JSON.parse(JSON.stringify(data))) })
  return renderWithRouter(
    <QueryClientProvider client={new QueryClient()}>
      <FriendsPreview
        viewerId="jakub"
        actions={actions}
      />
    </QueryClientProvider>,
  )
}
const friendLinks = () =>
  within(screen.getByRole("list", { name: "Přátelé" })).getAllByRole("listitem")

describe("„Lidé, které znám“, Můj profil › Přátelé (N46, Figma B-05, #307)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("nobody yet: one sentence, no links", async () => {
    await show(lists())

    expect(
      await screen.findByText("Zatím tu nikoho nemáš. Přátele si přidáš na jejich profilu."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /žádost/ })).not.toBeInTheDocument()
    expect(
      screen
        .getByRole("heading", { level: 2, name: "Lidé, které znám" })
        .querySelector(".highlight-keyword"),
    ).toHaveTextContent("znám")
  })

  it("the ways to new friends on top, under the heading", async () => {
    await show(lists(), <button type="button">Pozvi kamaráda</button>)

    expect(await screen.findByRole("button", { name: "Pozvi kamaráda" })).toBeInTheDocument()
  })

  it("the requests waiting for me as one row to the page where they are answered", async () => {
    await show(lists({ incoming: [request(7), request(6), request(5), request(4)] }))

    const row = await screen.findByRole("link", { name: /4 žádosti o přátelství/ })
    expect(row).toHaveAttribute("href", "/profil/pratele?tab=zadosti")
    expect(row).toHaveTextContent("Člověk 7, Člověk 6 a další 2")
    // answered on the page, not here
    expect(screen.queryByRole("button", { name: "Přijmout" })).not.toBeInTheDocument()
  })

  it("my own requests only as a link, with the sentence when there are no friends yet", async () => {
    await show(lists({ outgoing: [request(6)] }))

    expect(await screen.findByRole("link", { name: "Odeslané žádosti (1)" })).toHaveAttribute(
      "href",
      "/profil/pratele?tab=zadosti",
    )
    expect(screen.queryByRole("button", { name: /^Zrušit žádost/ })).not.toBeInTheDocument()
    expect(
      screen.getByText("Zatím tu nikoho nemáš. Přátele si přidáš na jejich profilu."),
    ).toBeInTheDocument()
  })

  it("six friends, the rest on „Všichni přátelé“, a toggle", async () => {
    await show(lists({ friends: [1, 2, 3, 4, 5, 6, 7, 8].map(person) }))

    await screen.findByRole("group", { name: "Přátelé (8)" })
    expect(friendLinks()).toHaveLength(6)
    const all = screen.getByRole("button", { name: "Všichni přátelé (8)" })
    expect(all).toHaveAttribute("aria-expanded", "false")
    await userEvent.click(all)

    expect(friendLinks()).toHaveLength(8)
    expect(all).toHaveTextContent("Zobrazit méně")
    expect(all).toHaveAttribute("aria-expanded", "true")
  })

  it("six friends or fewer: all of them, no toggle", async () => {
    await show(lists({ friends: [1, 2, 3].map(person) }))

    await screen.findByRole("group", { name: "Přátelé (3)" })
    expect(friendLinks()).toHaveLength(3)
    expect(screen.queryByRole("button", { name: /Všichni přátelé/ })).not.toBeInTheDocument()
  })
})
