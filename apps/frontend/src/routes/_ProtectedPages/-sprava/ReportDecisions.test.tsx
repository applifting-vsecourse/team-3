import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"

import { DismissSelectedDecision } from "./DismissSelectedDecision"
import { ReportDecisions } from "./ReportDecisions"

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn() },
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}))
vi.mock("sonner", () => ({ toast }))
vi.mock("@/lib/api-client", () => ({ api, HTTPError: Error }))

const organizer = {
  id: "org",
  name: "Marek Dvořák",
  isGone: false,
  role: "organizer",
  isAdmin: false,
} as const

const event: QueueTarget = {
  targetType: "event",
  targetId: "e1",
  targetLabel: "Zaručený výdělek",
  targetState: "active",
  rating: null,
  context: {
    kind: "event",
    startsAt: new Date("2026-12-06T08:00:00Z"),
    locality: "Praha 7",
    approvedCount: 3,
    maxParticipants: 20,
    status: "published",
  },
  responsible: organizer,
  count: 3,
  reasons: [{ reason: "spam", count: 3 }],
  reports: [],
  oldestAt: new Date("2026-12-01T18:12:00Z"),
  closed: null,
  otherOpen: 0,
  earlier: null,
}

// a past event: the block leaves it up, so its reports stay open
const past: QueueTarget = {
  ...event,
  context: { ...event.context!, startsAt: new Date("2026-11-01T08:00:00Z") } as never,
}

const rating: QueueTarget = {
  ...event,
  targetType: "rating",
  targetId: "ra1",
  context: null,
  rating: {
    stars: 1,
    organizerStars: 1,
    comment: "Podvodník.",
    author: { id: "p2", name: "Lukáš Černý", isGone: false },
    participant: null,
    isOnPublicProfile: false,
    event: { id: "e2", title: "Deskovky" },
  },
  responsible: { ...organizer, id: "p2", name: "Lukáš Černý", role: "author" },
}

const show = (target: QueueTarget) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ReportDecisions
        target={target}
        viewerId="admin"
      />
    </QueryClientProvider>,
  )

/** Opens the trigger's dialog, writes the reason and confirms. */
const decideWithReason = async (trigger: string, submit: string, reason: string) => {
  await userEvent.click(screen.getByRole("button", { name: trigger }))
  const dialog = await screen.findByRole("dialog")
  await userEvent.type(within(dialog).getByRole("textbox"), reason)
  await userEvent.click(within(dialog).getByRole("button", { name: submit }))
}

beforeEach(() => {
  api.post.mockReset().mockReturnValue({ json: () => Promise.resolve({ dismissed: 3 }) })
  vi.clearAllMocks()
})

const preview = {
  name: "Marek Dvořák",
  upcomingEvents: 0,
  signedUp: 0,
  groups: [],
  openReports: 3,
}

describe("ReportDecisions (#71, Figma S-01d)", () => {
  it("a published event: deactivate, dismiss, and block its organizer apart", async () => {
    await show(event)

    expect(screen.getByRole("button", { name: "Deaktivovat akci" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Zablokovat organizátora" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Zamítnout nahlášení" })).toBeInTheDocument()
  })

  it("dismissing asks first, the reason is optional (Figma S-01zd, review #698)", async () => {
    await show(event)

    await userEvent.click(screen.getByRole("button", { name: "Zamítnout nahlášení" }))
    const dialog = await screen.findByRole("dialog", { name: "Zamítnout nahlášení?" })
    expect(api.post).not.toHaveBeenCalled()
    expect(dialog).toHaveTextContent("Zůstane jen v historii zásahů.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("admin/reports/dismiss", {
        json: { targets: [{ targetType: "event", targetId: "e1" }] },
      }),
    )
  })

  it("a written reason goes with the dismissal (#596)", async () => {
    await show(event)

    await userEvent.click(screen.getByRole("button", { name: "Zamítnout nahlášení" }))
    const dialog = await screen.findByRole("dialog", { name: "Zamítnout nahlášení?" })
    await userEvent.type(within(dialog).getByRole("textbox"), "Nic urážlivého.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("admin/reports/dismiss", {
        json: { targets: [{ targetType: "event", targetId: "e1" }], note: "Nic urážlivého." },
      }),
    )
    expect(toast.success).toHaveBeenCalledWith("Nahlášení je zamítnuté.")
  })

  it("says when another superadmin decided first: nothing was left open (review #698)", async () => {
    api.post.mockReturnValue({ json: () => Promise.resolve({ dismissed: 0 }) })
    await show(event)

    await decideWithReason("Zamítnout nahlášení", "Zamítnout", "Nic urážlivého.")

    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith("Tohle nahlášení už mezitím vyřídil jiný správce."),
    )
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("„Zamítnout vybrané“ dismisses the picked targets with one reason", async () => {
    const onDone = vi.fn()
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <DismissSelectedDecision
          picked={[
            { targetType: "event", targetId: "e1" },
            { targetType: "user", targetId: "u9" },
          ]}
          onDone={onDone}
        />
      </QueryClientProvider>,
    )

    await userEvent.click(screen.getByRole("button", { name: "Zamítnout vybrané" }))
    const dialog = await screen.findByRole("dialog", { name: "Zamítnout nahlášení u 2 cílů?" })
    await userEvent.type(within(dialog).getByRole("textbox"), "Spor mezi hráči, nic dalšího.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(api.post).toHaveBeenCalledWith("admin/reports/dismiss", {
      json: {
        targets: [
          { targetType: "event", targetId: "e1" },
          { targetType: "user", targetId: "u9" },
        ],
        note: "Spor mezi hráči, nic dalšího.",
      },
    })
  })

  it("a cancelled event has nothing to deactivate", async () => {
    await show({ ...event, context: { ...event.context!, status: "cancelled" } as never })

    expect(screen.queryByRole("button", { name: "Deaktivovat akci" })).toBeNull()
    expect(screen.getByRole("button", { name: "Zamítnout nahlášení" })).toBeInTheDocument()
  })

  it("„Smazat hodnocení“ deletes the rating with the reason", async () => {
    await show(rating)

    await decideWithReason("Smazat hodnocení", "Smazat", "Urážky místo hodnocení.")

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("admin/ratings/rating/ra1/delete", {
        json: { reason: "Urážky místo hodnocení." },
      }),
    )
  })

  it("„Zablokovat organizátora“ opens the block dialog for the organizer", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve(preview) })
    await show(event)

    await userEvent.click(screen.getByRole("button", { name: "Zablokovat organizátora" }))

    const dialog = await screen.findByRole("dialog", { name: "Zablokovat uživatele?" })
    expect(await within(dialog).findByText(/Marek Dvořák se odhlásí všude/)).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("admin/users/org/block-preview")
  })

  it("blocking a past event's organizer says the event's reports stay open (review #698)", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve(preview) })
    await show(past)

    await userEvent.click(screen.getByRole("button", { name: "Zablokovat organizátora" }))

    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "Tohle nahlášení blokace nevyřídí: zůstane otevřené a rozhodneš o něm zvlášť.",
    )
  })

  it("blocking an upcoming event's organizer resolves it: the block takes it down (QA-A025, review #698)", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve(preview) })
    await show({
      ...event,
      context: { ...event.context!, startsAt: new Date("2099-12-06T08:00:00Z") } as never,
    })

    await userEvent.click(screen.getByRole("button", { name: "Zablokovat organizátora" }))

    const dialog = await screen.findByRole("dialog")
    await within(dialog).findByText(/Marek Dvořák se odhlásí všude/)
    expect(dialog).not.toHaveTextContent("zůstane otevřené")
  })

  it("no block for a superadmin or when nobody is left to block", async () => {
    await show({ ...event, responsible: { ...organizer, isAdmin: true } })
    expect(screen.queryByRole("button", { name: /^Zablokovat/ })).toBeNull()
  })

  it("a group: „Deaktivovat skupinu“ with the reason, and „Zablokovat správce“ (#71)", async () => {
    api.post.mockResolvedValue(undefined)
    await show({
      ...event,
      targetType: "group",
      targetId: "g1",
      context: { kind: "group", members: 12 },
      responsible: { ...organizer, role: "admin" },
    })

    expect(screen.queryByRole("button", { name: "Deaktivovat akci" })).toBeNull()
    expect(screen.getByRole("button", { name: "Zablokovat správce" })).toBeInTheDocument()
    await decideWithReason("Deaktivovat skupinu", "Deaktivovat", "Prodej doplňků stravy.")

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("admin/groups/g1/hide", {
        json: { reason: "Prodej doplňků stravy." },
      }),
    )
  })

  it("a deactivated group has nothing to deactivate", async () => {
    await show({
      ...event,
      targetType: "group",
      targetState: "deactivated",
      context: { kind: "group", members: 12 },
    })

    expect(screen.queryByRole("button", { name: "Deaktivovat skupinu" })).toBeNull()
  })
})
