import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { NotificationList } from "@/features/notifications/components/NotificationList"

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock("@/lib/api-client", () => ({ api }))
vi.mock("sonner", () => ({ toast }))

const asJson = (body: unknown) => ({
  json: () => Promise.resolve(JSON.parse(JSON.stringify(body))),
})
/** As ky answers: a promise of the response, with `.json()` on it too. */
const reply = (body: unknown) => Object.assign(Promise.resolve(asJson(body)), asJson(body))
const created = new Date(Date.now() - 5 * 60_000)
// who asks to my event or group is close to me (#346): their full name too
const jana = { id: "jana", nickname: "Jana N.", fullName: "Jana Nováková" }
// who asks for friendship isn't yet: the nickname only
const petr = { id: "petr", nickname: "Petr M.", fullName: null }
const row = (id: string, type: string, text: string, decision: unknown) => ({
  id,
  type,
  text,
  path: "/akce/e1#zadosti",
  createdAt: created,
  readAt: null,
  decision,
})
const eventAsk = row("n3", "request_received", "Jana N. se chce zúčastnit akce „Volejbal“.", {
  kind: "event",
  targetId: "e1",
  person: jana,
  recruitingPaused: false,
})
const groupAsk = (isRecruitingPaused = false) =>
  row("n2", "group_join_request", "Jana N. chce do skupiny „Florbal“.", {
    kind: "group",
    targetId: "g1",
    person: jana,
    recruitingPaused: isRecruitingPaused,
  })
const friendAsk = row("n1", "friend_request", "Petr M. ti posílá žádost o přátelství.", {
  kind: "friend",
  targetId: "petr",
  person: petr,
  recruitingPaused: false,
})
const freed = row("n0", "place_freed", "Na akci „Běh“ se uvolnilo místo.", null)
const news = row("n9", "event_changed", "U akce „Deskovky“ se změnil termín.", null)

const centre = (waiting: unknown[], others: unknown[] = []) =>
  asJson({
    items: [...waiting, ...others],
    unreadCount: waiting.length + others.length,
    waiting,
    waitingUnreadCount: waiting.length,
  })

/** The list as it is, and once decided as it comes back: without the row. */
const serve = (waiting: unknown[], afterwards: unknown[] = []) => {
  api.get.mockReturnValueOnce(centre(waiting)).mockReturnValue(centre(afterwards))
}

const show = () =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NotificationList viewerId="jakub" />
    </QueryClientProvider>,
  )

describe("„Čeká na tebe“ buttons (N13, #596, Figma C-07)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.get.mockReset()
    api.post.mockImplementation(() => reply({}))
    api.patch.mockImplementation(() => reply({}))
  })

  it("approving a request to my event is one click: read, gone, a toast, the focus stays in the list", async () => {
    serve([eventAsk])
    await show()

    await userEvent.click(
      await screen.findByRole("button", { name: "Schválit: Jana N. (Jana Nováková)" }),
    )

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("events/e1/participants/approve", {
        json: { userIds: ["jana"] },
      }),
    )
    expect(api.post).toHaveBeenCalledWith("notifications/n3/read")
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Schválit/ })).not.toBeInTheDocument(),
    )
    expect(toast.success).toHaveBeenCalledWith("Schváleno: Jana N. (Jana Nováková)")
    // the last one went with its section; the focus is on what stays, not <body> (review #705)
    expect(screen.getByRole("region", { name: "Upozornění" })).toHaveFocus()
  })

  it("rejecting a request to my event asks first and says what the applicant will see", async () => {
    serve([eventAsk])
    await show()

    await userEvent.click(
      await screen.findByRole("button", { name: "Zamítnout: Jana N. (Jana Nováková)" }),
    )
    const dialog = await screen.findByRole("dialog", { name: "Zamítnout žádost?" })
    expect(dialog).toHaveTextContent(
      "Jana N. (Jana Nováková) uvidí na detailu akce, že žádost byla zamítnuta, a novou na tuhle akci už poslat nepůjde.",
    )
    expect(api.post).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("events/e1/participants/reject", {
        json: { userIds: ["jana"] },
      }),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(toast.success).toHaveBeenCalledWith("Zamítnuto: Jana N. (Jana Nováková)")
  })

  it("a request to my group: Schválit is one click", async () => {
    serve([groupAsk()])
    await show()

    await userEvent.click(
      await screen.findByRole("button", { name: "Schválit: Jana N. (Jana Nováková)" }),
    )

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("groups/g1/requests/jana/approve"))
  })

  it("rejecting a request to my group says what the applicant may do, as the management does", async () => {
    serve([groupAsk()])
    await show()

    await userEvent.click(await screen.findByRole("button", { name: /^Zamítnout/ }))
    const dialog = await screen.findByRole("dialog", { name: "Zamítnout žádost?" })
    expect(dialog).toHaveTextContent(
      "Jana N. (Jana Nováková) uvidí na stránce skupiny zase „Požádat o členství“ a o členství může požádat znovu.",
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("groups/g1/requests/jana/reject"))
  })

  it("a group that doesn't recruit: asking again only once recruiting is on (#606)", async () => {
    serve([groupAsk(true)])
    await show()

    await userEvent.click(await screen.findByRole("button", { name: /^Zamítnout/ }))

    expect(await screen.findByRole("dialog", { name: "Zamítnout žádost?" })).toHaveTextContent(
      "Jana N. (Jana Nováková) uvidí na stránce skupiny, že teď nenabírá nové členy. Znovu požádat půjde, až nábor zapneš.",
    )
  })

  it("a friendship names the nickname only (#346); Zamítnout refuses quietly, without a dialog", async () => {
    serve([friendAsk])
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Zamítnout: Petr M." }))

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("friends/petr", { json: { status: "rejected" } }),
    )
    expect(toast.success).toHaveBeenCalledWith("Žádost odmítnuta.")
  })

  it("Přijmout only accepts: a request withdrawn meanwhile is refused, never a new one (review #705)", async () => {
    serve([friendAsk], [friendAsk])
    api.post.mockImplementation((url: string) =>
      reply(url === "friends/petr" ? { state: "friends" } : {}),
    )
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Přijmout: Petr M." }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Petr M. je teď mezi přáteli."))
    expect(api.post).toHaveBeenCalledWith("friends/petr", { searchParams: { intent: "accept" } })

    api.post.mockImplementation((url: string) =>
      url === "friends/petr" ? Promise.reject(new Error("Žádost už neplatí.")) : reply({}),
    )
    await userEvent.click(await screen.findByRole("button", { name: "Přijmout: Petr M." }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Žádost už neplatí."))
  })

  it("a freed place has no buttons, only the link", async () => {
    serve([freed], [freed])
    await show()

    await screen.findByRole("link", { name: /uvolnilo místo/ })
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("a refusal (decided elsewhere meanwhile) says why and leaves the row to try again, unread", async () => {
    api.get.mockReturnValue(centre([eventAsk], [news]))
    api.post.mockImplementationOnce(() => Promise.reject(new Error("Žádost už nečeká.")))
    await show()

    const approve = await screen.findByRole("button", { name: /^Schválit/ })
    await userEvent.click(approve)

    await waitFor(() => expect(approve).toBeEnabled())
    expect(toast.error).toHaveBeenCalledWith("Žádost už nečeká.")
    expect(api.post).not.toHaveBeenCalledWith("notifications/n3/read")
    // asked again, so the row shows what is true now
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
  })
})
