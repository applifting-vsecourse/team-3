import { useSearch } from "@tanstack/react-router"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type * as Env from "@/config/env"
import type * as ApiClient from "@/lib/api-client"
import { renderWithRouter } from "@/test/renderWithRouter"

import {
  OrganizerAction,
  useEventManagement,
} from "@/features/events/components/management/EventManagement"
import { anEventDetail } from "@/features/events/test/anEvent"
import type { EventDetailSearch } from "@/features/premium/lib/premiumSearch"

import { EventDetailDialogs } from "./EventDetailDialogs"
import { EventVisibility } from "./EventVisibility"
import { useEventVisibility } from "./useEventVisibility"

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock("@/config/env", async (importOriginal) => ({
  ...(await importOriginal<typeof Env>()),
  isPremiumEnabled: true,
}))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get, post },
}))

const balance = { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null }
const plans = {
  prices: { plus: 149, plus_year: 1490, topping: 49, promotion: 99 },
  plusToppingsPerMonth: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 20, plus: 50 },
  starterToppings: 3,
  starterPromotions: 1,
  starterMembersOnlyEvents: 3,
}
const status = {
  plan: "free",
  plusValidUntil: null,
  toppings: balance,
  promotions: balance,
  starterMembersOnlyLeft: 0,
}

const event = anEventDetail({
  status: "published",
  visibility: "public",
  startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
})

/** The route's part: the address goes in as `search`. */
function Dialogs({ viewerId }: { viewerId: string }) {
  const search: EventDetailSearch = useSearch({ strict: false })
  return (
    <>
      <EventDetailDialogs
        event={event}
        viewerId={viewerId}
        search={search}
      />
      <EventVisibility
        event={event}
        viewerId={viewerId}
        search={search}
      />
    </>
  )
}

const show = (url: string, viewerId = event.organizer.id) =>
  renderWithRouter(<Dialogs viewerId={viewerId} />, { url })

describe("EventDetailDialogs and EventVisibility", () => {
  beforeEach(() => {
    get.mockImplementation((url: string) => ({
      // the topping's own state stays loading: here only which dialog the address opens matters
      json: () =>
        url === "plans"
          ? Promise.resolve(plans)
          : url === "premium/me"
            ? Promise.resolve(status)
            : new Promise(() => undefined),
    }))
  })

  it("`?zverejneno=1` opens „Akce je venku“, and closing it cleans the address", async () => {
    const { router } = await show("/?zverejneno=1")
    expect(screen.getByRole("dialog", { name: "Akce je venku" })).toBeInTheDocument()

    await userEvent.keyboard("{Escape}")

    await waitFor(() => expect(router.state.location.search).toEqual({}))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("opening and closing the dialog leaves the page where it was scrolled", async () => {
    const { router } = await show("/#ucastnici")
    const navigate = vi.spyOn(router, "navigate")

    await userEvent.click(screen.getByRole("button", { name: "Zviditelnit akci" }))
    await screen.findByRole("dialog")
    await userEvent.keyboard("{Escape}")

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(2))
    for (const [options] of navigate.mock.calls) {
      expect(options).toMatchObject({ resetScroll: false, hashScrollIntoView: false })
    }
    expect(router.state.location.hash).toBe("ucastnici")
  })

  it("„Topovat“ in it goes on to the topping dialog", async () => {
    const { router } = await show("/?zverejneno=1")

    await userEvent.click(await screen.findByRole("button", { name: /^Topovat za/ }))

    await waitFor(() => expect(router.state.location.search).toEqual({ topovat: 1 }))
    expect(screen.queryByRole("dialog", { name: "Akce je venku" })).toBeNull()
    expect(screen.getByRole("tab", { name: "Topovat", selected: true })).toBeInTheDocument()
  })

  it.each([
    ["topovat", "Topovat"],
    ["propagovat", "Promovat"],
  ])("`?%s=1` opens its tab, and closing it cleans the address", async (flag, tab) => {
    const { router } = await show(`/?${flag}=1`)
    expect(screen.getByRole("tab", { name: tab, selected: true })).toBeInTheDocument()

    await userEvent.keyboard("{Escape}")

    await waitFor(() => expect(router.state.location.search).toEqual({}))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it.each(["zverejneno", "topovat", "propagovat"])(
    "`?%s=1` opens nothing for anyone but the organizer",
    async (flag) => {
      await show(`/?${flag}=1`, "someone-else")
      expect(screen.queryByRole("dialog")).toBeNull()
    },
  )
})

/** The two places in the detail are different subtrees. A refresh can replace the whole dialog. */
function Organizer({ isPromoted = false }: { isPromoted?: boolean }) {
  const search: EventDetailSearch = useSearch({ strict: false })
  const viewerId = event.organizer.id
  const detail = anEventDetail({
    ...event,
    approvalMode: "approval",
    canManage: true,
    approvedCount: 2,
    missingToMin: 2,
    recommendedUntil: isPromoted ? event.startsAt : null,
  })
  const state = useEventManagement(detail.id, detail, viewerId)
  const visibility = useEventVisibility(detail, viewerId, search, state.participants.requests)
  return (
    <>
      <div>{visibility.promotionOffer}</div>
      <OrganizerAction
        event={detail}
        viewerId={viewerId}
        state={state}
        isQuiet={visibility.hasPromotionOffer}
      />
      <div>{visibility.quietVisibility}</div>
    </>
  )
}

describe("the organizer's promotion and requests", () => {
  const showOrganizer = (count: number) => {
    const requests = Array.from({ length: count }, (_, i) => ({
      id: String(i),
      nickname: "Hráč " + i,
      fullName: null,
      requestedAt: new Date(),
      message: null,
    }))
    const responses: Record<string, unknown> = {
      plans,
      "premium/me": status,
      "events/e1/participants": { participants: [], requests },
      "events/e1/messages": { messages: [], total: 0, remainingToday: 1 },
      "events/e1/promotion": {
        refusal: null,
        recommendedUntil: null,
        endsAtIfPromotedNow: event.startsAt,
        promotions: { ...balance, fromPlan: 1, total: 1 },
        plan: "plus",
      },
    }
    get.mockImplementation((path: string) => ({ json: () => Promise.resolve(responses[path]) }))
    post.mockReset().mockReturnValue({
      json: () =>
        Promise.resolve({ recommendedUntil: event.startsAt, source: "plan", promotions: balance }),
    })
    return renderWithRouter(<Organizer />)
  }

  it.each([2, 3])("with %i requests for two missing people, deciding is primary", async (count) => {
    await showOrganizer(count)
    const requests = await screen.findByRole("button", { name: "Vyřídit žádosti (" + count + ")" })
    expect(requests).toHaveAttribute("data-variant", "default")
    expect(screen.queryByRole("button", { name: "Promovat akci" })).toBeNull()
    const quiet = screen.getByRole("button", { name: "Zviditelnit akci" })
    expect(quiet).toHaveAttribute("data-variant", "outline")
    await userEvent.click(quiet)
    expect(await screen.findByRole("tab", { name: "Promovat", selected: true })).toBeInTheDocument()
  })

  it.each(["before closing", "after closing"])(
    "after confirmation focus follows the button when the detail refreshes %s",
    async (timing) => {
      const { rerender } = await showOrganizer(1)
      const offer = await screen.findByRole("button", { name: "Promovat akci" })
      expect(screen.getByRole("button", { name: "Vyřídit žádosti (1)" })).toHaveAttribute(
        "data-variant",
        "outline",
      )
      await userEvent.click(offer)
      const confirm = await screen.findByRole("button", { name: "Promovat" })
      if (timing === "before closing") rerender(<Organizer isPromoted />)
      await userEvent.click(confirm)
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
      expect(post).toHaveBeenCalledWith("events/e1/promotion", { json: { expectedSource: "plan" } })
      if (timing === "after closing") {
        await waitFor(() => expect(offer).toHaveFocus())
        rerender(<Organizer isPromoted />)
      }
      const quiet = await screen.findByRole("button", { name: "Zviditelnit akci" })
      await waitFor(() => expect(quiet).toHaveFocus())
    },
  )

  it("a background refresh does not take focus from the requests", async () => {
    const { rerender } = await showOrganizer(1)
    const requests = await screen.findByRole("button", { name: "Vyřídit žádosti (1)" })
    requests.focus()
    rerender(<Organizer isPromoted />)
    await screen.findByRole("button", { name: "Zviditelnit akci" })
    expect(requests).toHaveFocus()
  })
})
