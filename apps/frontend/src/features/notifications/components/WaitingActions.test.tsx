import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { NotificationList } from "@/features/notifications/components/NotificationList"

const { api } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))
vi.mock("@/lib/api-client", () => ({ api }))

const asJson = (body: unknown) => ({
  json: () => Promise.resolve(JSON.parse(JSON.stringify(body))),
})
const created = new Date(Date.now() - 5 * 60_000)
const row = (id: string, type: string, text: string, decision: unknown) => ({
  id,
  type,
  text,
  path: "/akce/e1#zadosti",
  createdAt: created,
  readAt: null,
  decision,
})
const eventAsk = row("n3", "request_received", "Jana Nováková se chce zúčastnit akce „Volejbal“.", {
  kind: "event",
  targetId: "e1",
  userId: "jana",
  name: "Jana Nováková",
})
const groupAsk = row("n2", "group_join_request", "Jana Nováková chce do skupiny „Florbal“.", {
  kind: "group",
  targetId: "g1",
  userId: "jana",
  name: "Jana Nováková",
})
const friendAsk = row("n1", "friend_request", "Petr Malý ti posílá žádost o přátelství.", {
  kind: "friend",
  targetId: "petr",
  userId: "petr",
  name: "Petr Malý",
})
const freed = row("n0", "place_freed", "Na akci „Běh“ se uvolnilo místo.", null)

const serve = (waiting: unknown[]) =>
  api.get.mockReturnValue(
    asJson({
      items: waiting,
      unreadCount: waiting.length,
      waiting,
      waitingUnreadCount: waiting.length,
    }),
  )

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
    api.post.mockResolvedValue(asJson({}))
    api.patch.mockResolvedValue(asJson({}))
  })

  it("approving a request to my event is one click; the upozornění is read and the list asked again", async () => {
    serve([eventAsk])
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Schválit: Jana Nováková" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("events/e1/participants/approve", {
        json: { userIds: ["jana"] },
      }),
    )
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("notifications/n3/read"))
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
  })

  it("rejecting a request to my event asks first and says what the applicant will see", async () => {
    serve([eventAsk])
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Zamítnout: Jana Nováková" }))
    const dialog = await screen.findByRole("dialog", { name: "Zamítnout žádost?" })
    expect(dialog).toHaveTextContent(
      "Jana Nováková uvidí na detailu akce, že žádost byla zamítnuta, a novou na tuhle akci už poslat nepůjde.",
    )
    expect(api.post).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("events/e1/participants/reject", {
        json: { userIds: ["jana"] },
      }),
    )
  })

  it("a request to my group: Schválit, and Zamítnout after asking", async () => {
    serve([groupAsk])
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Zamítnout: Jana Nováková" }))
    const dialog = await screen.findByRole("dialog", { name: "Zamítnout žádost?" })
    expect(dialog).toHaveTextContent("Jana Nováková o členství může požádat znovu.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("groups/g1/requests/jana/reject"))
  })

  it("a friendship: Přijmout asks back, Zamítnout refuses quietly without a dialog", async () => {
    serve([friendAsk])
    await show()

    await userEvent.click(await screen.findByRole("button", { name: "Zamítnout: Petr Malý" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("friends/petr", { json: { status: "rejected" } }),
    )

    await userEvent.click(screen.getByRole("button", { name: "Přijmout: Petr Malý" }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("friends/petr"))
  })

  it("a freed place has no buttons, only the link", async () => {
    serve([freed])
    await show()

    await screen.findByRole("link", { name: /uvolnilo místo/ })
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("a refusal (decided elsewhere meanwhile) leaves the row to try again, unread", async () => {
    serve([eventAsk])
    api.post.mockRejectedValueOnce(new Error("Žádost už nečeká."))
    await show()

    const approve = await screen.findByRole("button", { name: "Schválit: Jana Nováková" })
    await userEvent.click(approve)

    await waitFor(() => expect(approve).toBeEnabled())
    expect(api.post).not.toHaveBeenCalledWith("notifications/n3/read")
    // asked again, so the row shows what is true now
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
  })
})
