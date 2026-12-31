import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { FriendLists } from "@/features/friends/api/friendsSchemas"
import type { FriendsTab } from "@/features/friends/lib/friends"

import { FriendsPage } from "./FriendsPage"

const { api } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock("@/lib/api-client", () => ({ api }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const person = (id: string, name: string, interests: string[] = []) => ({
  id,
  nickname: name,
  fullName: null,
  interests: interests.map((interest) => ({ id: interest, name: interest })),
})
const lists = (changes: Partial<FriendLists> = {}): FriendLists => ({
  friends: [
    person("eva", "Eva Horáková", ["Jóga", "Turistika"]),
    person("petra", "Petra Nováková"),
  ],
  incoming: [],
  outgoing: [],
  ...changes,
})
// what the API sends: dates as ISO strings
const asJson = (body: unknown) => ({
  json: () => Promise.resolve(JSON.parse(JSON.stringify(body))),
})

const show = (
  data: FriendLists,
  urlTab?: FriendsTab,
  onTabChange = vi.fn(),
  emptyFriendsActions?: ReactNode,
  onRequestDecided?: () => Promise<unknown>,
) => {
  api.get.mockReturnValue(asJson(data))
  return renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <FriendsPage
        viewerId="jakub"
        urlTab={urlTab}
        onTabChange={onTabChange}
        emptyFriendsActions={emptyFriendsActions}
        onRequestDecided={onRequestDecided}
      />
    </QueryClientProvider>,
  )
}

describe("/profil/pratele (Figma B-09, #307)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("opens on Přátelé: the friends with their interests, leading to their profiles", async () => {
    await show(lists())

    const friends = await screen.findByRole("list", { name: "Přátelé" })
    expect(within(friends).getByRole("link", { name: "Eva Horáková" })).toHaveAttribute(
      "href",
      "/uzivatele/eva",
    )
    expect(within(friends).getByText("Jóga · Turistika")).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Přátelé · 2" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    expect(screen.getByRole("tab", { name: "Žádosti · 0" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1, name: "Lidé, které znám" })).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("friends")
  })

  it("opens on Žádosti while a request waits for me", async () => {
    await show(
      lists({
        incoming: [
          { person: person("tomas", "Tomáš Dvořák"), requestedAt: new Date("2026-11-17") },
        ],
      }),
    )

    expect(await screen.findByRole("tab", { name: "Žádosti · 1" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  // QA-10: „Žádosti · 0“ above a sent request waiting in the tab
  it.each([
    ["none", 0, 0, "Žádosti · 0"],
    ["one received", 1, 0, "Žádosti · 1"],
    ["one sent", 0, 1, "Žádosti · 1"],
    ["both", 2, 1, "Žádosti · 3"],
  ])("the chip counts every request in its tab: %s", async (_, received, sent, name) => {
    const requests = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) => ({
        person: person(`${prefix}${i}`, `${prefix} ${i}`),
        requestedAt: new Date("2026-11-17"),
      }))
    await show(
      lists({ incoming: requests("prichozi", received), outgoing: requests("odeslana", sent) }),
    )

    expect(await screen.findByRole("tab", { name })).toBeInTheDocument()
  })

  it("the chip in the URL wins and a click asks to change it", async () => {
    const onTabChange = vi.fn()
    await show(lists(), "zadosti", onTabChange)

    expect(await screen.findByText("Žádné žádosti o přátelství")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("tab", { name: "Přátelé · 2" }))
    expect(onTabChange).toHaveBeenCalledWith("pratele")
  })

  it("searches the friends by name, without diacritics, and says when nobody matches", async () => {
    await show(lists())

    const search = await screen.findByRole("searchbox", { name: "Hledat mezi přáteli" })
    await userEvent.type(search, "novakova")
    expect(screen.getByRole("link", { name: "Petra Nováková" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Eva Horáková" })).not.toBeInTheDocument()

    await userEvent.clear(search)
    await userEvent.type(search, "Radek")
    expect(
      screen.getByText("Nikoho takového mezi přáteli nemáš. Přátele si přidáš na jejich profilu."),
    ).toBeInTheDocument()
  })

  it("nobody yet: the sentence, the ways to friends the route passes in and the warning, no search (#474)", async () => {
    await show(
      lists({ friends: [] }),
      undefined,
      vi.fn(),
      <>
        <a href="/partaci">Najdi parťáka</a>
        <button type="button">Poslat pozvánku</button>
      </>,
    )

    expect(await screen.findByText("Zatím tu nikoho nemáš")).toBeInTheDocument()
    expect(screen.getByText("Najdi parťáky z okolí, nebo pozvi kamaráda.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Najdi parťáka" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Poslat pozvánku" })).toBeInTheDocument()
    expect(
      screen.getByText(
        "Kdo se přes odkaz zaregistruje, pošle ti žádost o přátelství. Přijmi jen ty, které znáš – přátelé vidí, na které akce jdeš.",
      ),
    ).toHaveClass("text-caption", "text-muted-foreground")
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument()
  })

  it("a search finding nobody has no way to new friends, only the sentence (#474)", async () => {
    await show(lists(), undefined, vi.fn(), <button type="button">Poslat pozvánku</button>)

    await userEvent.type(await screen.findByRole("searchbox"), "Radek")

    expect(
      screen.getByText("Nikoho takového mezi přáteli nemáš. Přátele si přidáš na jejich profilu."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Poslat pozvánku" })).not.toBeInTheDocument()
  })

  it("Žádosti: waiting for me with Odmítnout / Přijmout, mine with Zrušit žádost", async () => {
    api.post.mockReturnValue(asJson({ state: "friends" }))
    api.delete.mockReturnValue(asJson({ state: "none" }))
    await show(
      lists({
        incoming: [
          {
            person: person("tomas", "Tomáš Dvořák"),
            requestedAt: new Date("2026-11-17T10:00:00Z"),
          },
        ],
        outgoing: [
          {
            person: person("simona", "Simona Urbanová"),
            requestedAt: new Date("2026-11-16T10:00:00Z"),
          },
        ],
      }),
      "zadosti",
    )

    const incoming = await screen.findByRole("region", { name: "Příchozí (1)" })
    expect(within(incoming).getByText("Posílá ti žádost · 17. 11.")).toBeInTheDocument()
    await userEvent.click(within(incoming).getByRole("button", { name: /^Přijmout/ }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("friends/tomas", {
        searchParams: { intent: "accept" },
      }),
    )

    const outgoing = screen.getByRole("region", { name: "Odeslané (1)" })
    expect(within(outgoing).getByText("Žádost odeslána 16. 11.")).toBeInTheDocument()
    await userEvent.click(within(outgoing).getByRole("button", { name: /^Zrušit žádost/ }))
    await waitFor(() =>
      expect(api.delete).toHaveBeenCalledWith("friends/simona", {
        searchParams: { intent: "cancel" },
      }),
    )
  })

  it("the only request decided: the focus stays in the tab, not on <body> (QA-A172)", async () => {
    api.post.mockReturnValue(asJson({ state: "friends" }))
    await show(
      lists({
        incoming: [
          {
            person: person("tomas", "Tomáš Dvořák"),
            requestedAt: new Date("2026-11-17T10:00:00Z"),
          },
        ],
      }),
      "zadosti",
    )

    const incoming = await screen.findByRole("region", { name: "Příchozí (1)" })
    // accepted, the request is gone from the lists, and its section with it
    api.get.mockReturnValue(asJson(lists()))
    await userEvent.click(within(incoming).getByRole("button", { name: /^Přijmout/ }))

    expect(await screen.findByText("Žádné žádosti o přátelství")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("tabpanel")).toHaveFocus())
  })

  it("a decided request lets the route refresh the bell, its upozornění is gone (#430)", async () => {
    api.patch.mockReturnValue(asJson({ state: "none" }))
    const onRequestDecided = vi.fn().mockResolvedValue(undefined)
    await show(
      lists({
        incoming: [
          {
            person: person("tomas", "Tomáš Dvořák"),
            requestedAt: new Date("2026-11-17T10:00:00Z"),
          },
        ],
      }),
      "zadosti",
      vi.fn(),
      undefined,
      onRequestDecided,
    )

    const incoming = await screen.findByRole("region", { name: "Příchozí (1)" })
    await userEvent.click(within(incoming).getByRole("button", { name: /^Odmítnout/ }))
    await waitFor(() => expect(onRequestDecided).toHaveBeenCalled())
  })

  it("a failed load offers to try again", async () => {
    api.get.mockReturnValueOnce({ json: () => Promise.reject(new Error("offline")) })
    api.get.mockReturnValue(asJson(lists()))
    await renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <FriendsPage
          viewerId="jakub"
          urlTab={undefined}
          onTabChange={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(await screen.findByText("Lidi, které znáš, se nepodařilo načíst")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(await screen.findByRole("list", { name: "Přátelé" })).toBeInTheDocument()
  })
})
