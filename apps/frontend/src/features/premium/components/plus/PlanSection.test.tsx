import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PlanSection } from "./PlanSection"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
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
let status: () => unknown
beforeEach(() => {
  api.get
    .mockReset()
    .mockImplementation((url: string) => (url === "plans" ? answer(plans) : status()))
})

const renderSection = () =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PlanSection viewerId="u1" />
    </QueryClientProvider>,
  )

describe("PlanSection in Můj profil (#354)", () => {
  it("Plus: until when, the toppings left and when they refill", async () => {
    status = () =>
      answer({
        plan: "plus",
        plusValidUntil: "2026-12-29T10:00:00.000Z",
        toppings: {
          fromPlan: 2,
          starter: 0,
          purchased: 1,
          total: 3,
          refillsAt: "2026-11-30T23:00:00.000Z",
        },
        promotions: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
        starterMembersOnlyLeft: 0,
      })
    await renderSection()

    expect(await screen.findByText("Plus do 29. 12. 2026")).toBeVisible()
    expect(
      screen.getByText(
        "Zbývají 3 topování (2 z tarifu Plus, 1 dokoupené). Topování z tarifu Plus se 1. 12. 2026 doplní na 3, ostatní ti zůstanou.",
      ),
    ).toBeVisible()
    expect(screen.getByRole("link", { name: "Prodloužit Plus" })).toHaveAttribute(
      "href",
      "/platba?produkt=plus",
    )
  })

  it("Plus with the promotion used up: the line stays, with when it refills (#104)", async () => {
    status = () =>
      answer({
        plan: "plus",
        plusValidUntil: "2026-12-29T10:00:00.000Z",
        toppings: {
          fromPlan: 3,
          starter: 0,
          purchased: 0,
          total: 3,
          refillsAt: "2026-11-30T23:00:00.000Z",
        },
        promotions: {
          fromPlan: 0,
          starter: 0,
          purchased: 0,
          total: 0,
          refillsAt: "2026-11-30T23:00:00.000Z",
        },
        starterMembersOnlyLeft: 0,
      })
    await renderSection()

    expect(
      await screen.findByText("Žádné promování ti nezbývá. Doplní se 1. 12. 2026 na 1."),
    ).toBeVisible()
  })

  it("Plus ending before the refill: it comes with extending Plus", async () => {
    const used = { fromPlan: 1, starter: 0, purchased: 0, total: 1, refillsAt: null }
    status = () =>
      answer({
        plan: "plus",
        plusValidUntil: "2026-11-22T10:00:00.000Z",
        toppings: used,
        promotions: used,
        refillsIfExtendedAt: "2026-11-22T10:00:00.000Z",
        starterMembersOnlyLeft: 0,
      })
    await renderSection()

    expect(
      await screen.findByText(
        "Když Plus prodloužíš, 22. 11. 2026 budeš mít z Plus zase 3 topování a 1 promování.",
      ),
    ).toBeVisible()
  })

  it("Free at the start: the free toppings, promotion and members-only events left", async () => {
    status = () =>
      answer({
        plan: "free",
        plusValidUntil: null,
        toppings: { fromPlan: 0, starter: 3, purchased: 0, total: 3, refillsAt: null },
        promotions: { fromPlan: 0, starter: 1, purchased: 0, total: 1, refillsAt: null },
        starterMembersOnlyLeft: 2,
      })
    await renderSection()

    expect(await screen.findByText("Zbývají 3 topování (3 zdarma).")).toBeVisible()
    expect(screen.getByText("Zbývá 1 promování (1 zdarma).")).toBeVisible()
    expect(screen.getByText("Zbývají 2 akce jen pro členy zdarma.")).toBeVisible()
  })

  it("Free without toppings: what Plus adds and the way to the plans", async () => {
    status = () =>
      answer({
        plan: "free",
        plusValidUntil: null,
        toppings: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
        promotions: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
        starterMembersOnlyLeft: 0,
      })
    await renderSection()

    expect(await screen.findByText("Free")).toBeVisible()
    expect(screen.getByText("Žádné topování ti nezbývá.")).toBeVisible()
    expect(screen.getByText("Akce skupiny jen pro členy zdarma už máš založené.")).toBeVisible()
    expect(screen.getByRole("link", { name: "Zobrazit tarify" })).toHaveAttribute("href", "/tarify")
  })

  it("loading, then an error with a retry", async () => {
    status = () => ({ json: () => Promise.reject(new Error("Bez spojení.")) })
    await renderSection()

    expect(screen.getByLabelText("Načítám tarif")).toHaveAttribute("aria-busy", "true")
    expect(await screen.findByText("Tarif se nepodařilo načíst.")).toBeVisible()
    status = () =>
      answer({
        plan: "free",
        plusValidUntil: null,
        toppings: { fromPlan: 0, starter: 0, purchased: 1, total: 1, refillsAt: null },
        promotions: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
        starterMembersOnlyLeft: 0,
      })
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(await screen.findByText("Zbývá 1 topování (1 dokoupené).")).toBeVisible()
  })
})
