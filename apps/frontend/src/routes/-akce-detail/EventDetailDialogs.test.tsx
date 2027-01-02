import { useSearch } from "@tanstack/react-router"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type * as Env from "@/config/env"
import type * as ApiClient from "@/lib/api-client"
import { renderWithRouter } from "@/test/renderWithRouter"

import { anEventDetail } from "@/features/events/test/anEvent"
import type { EventDetailSearch } from "@/features/premium/lib/premiumSearch"

import { EventDetailDialogs } from "./EventDetailDialogs"

const { get } = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock("@/config/env", async (importOriginal) => ({
  ...(await importOriginal<typeof Env>()),
  isPremiumEnabled: true,
}))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get },
}))

const balance = { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null }
const plans = {
  prices: { plus: 99, plus_year: 990, topping: 49, promotion: 99 },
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
    <EventDetailDialogs
      event={event}
      viewerId={viewerId}
      search={search}
    />
  )
}

const show = (url: string, viewerId = event.organizer.id) =>
  renderWithRouter(<Dialogs viewerId={viewerId} />, { url })

describe("EventDetailDialogs", () => {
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
