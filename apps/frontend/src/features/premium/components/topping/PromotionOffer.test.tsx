import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"

import { PromotionOffer } from "./PromotionOffer"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const plans = {
  prices: { plus: 149, plus_year: 1490, topping: 49, promotion: 99 },
  plusToppingsPerMonth: 3,
  toppingDays: 7,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  friendRequestsPerDay: { free: 3, plus: 20 },
  starterToppings: 3,
  starterPromotions: 1,
  starterMembersOnlyEvents: 3,
}
const statusWith = (total: number) => {
  const balance = { fromPlan: 0, starter: 0, purchased: total, total, refillsAt: null }
  return {
    plan: "free",
    plusValidUntil: null,
    toppings: balance,
    promotions: balance,
    starterMembersOnlyLeft: 3,
  }
}

/** The offer with GET premium/me answering `status`. */
const renderOffer = (
  status: () => Promise<unknown>,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) => {
  api.get.mockImplementation((path: string) => ({
    json: path === "plans" ? () => Promise.resolve(plans) : status,
  }))
  const onPromote = vi.fn()
  render(
    <QueryClientProvider client={client}>
      <PromotionOffer
        viewerId="org"
        missingToMin={2}
        activityName="Běh"
        action={<button onClick={onPromote}>Promovat akci</button>}
      />
    </QueryClientProvider>,
  )
  return onPromote
}

const who = "Promování ji ukáže lidem do 25 km, které baví běh. Sdílet odkaz je zdarma."

describe("PromotionOffer: what promoting costs me", () => {
  beforeEach(() => api.get.mockReset())

  it("the balance failed to load: no price, no balance, and the dialog still opens", async () => {
    const onPromote = renderOffer(() => Promise.reject(new Error("Server neodpovídá.")))

    expect(await screen.findByText(who)).toBeInTheDocument()
    expect(screen.queryByText(/Kč|Zbýv/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Promovat akci" }))
    expect(onPromote).toHaveBeenCalledOnce()
  })

  it("a failed refresh hides the previous balance, even when it was positive", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const key = premiumKeys.status("org")
    client.setQueryData(key, statusWith(1))
    renderOffer(() => Promise.reject(new Error("Server neodpovídá.")), client)

    await waitFor(() => expect(client.getQueryState(key)?.status).toBe("error"))
    expect(await screen.findByText(who)).toBeInTheDocument()
    expect(screen.queryByText(/Kč|Zbýv/)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Promovat akci" })).toBeEnabled()
  })

  it("still loading: the text waits, the button doesn't", async () => {
    renderOffer(() => new Promise(() => undefined))

    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
    expect(screen.queryByText(/Promování ji/)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Promovat akci" })).toBeEnabled()
  })

  it("is a card on the paid surface, named by how many are missing", async () => {
    renderOffer(() => Promise.resolve(statusWith(0)))

    const offer = screen.getByRole("region", { name: "Chybí ti 2 lidi do minima" })
    expect(offer).toHaveClass("on-plus")
    expect(within(offer).getByText("Promování")).toBeInTheDocument()
    expect(within(offer).getByRole("button", { name: "Promovat akci" })).toBeInTheDocument()
    await screen.findByText(who)
  })

  it("none left: the price", async () => {
    renderOffer(() => Promise.resolve(statusWith(0)))

    expect(await screen.findByText(who)).toBeInTheDocument()
    const button = screen.getByRole("button", { name: "Promovat akci" })
    expect(button.nextElementSibling).toBe(screen.getByText("99 Kč"))
  })

  it("some left: how many, not the price", async () => {
    renderOffer(() => Promise.resolve(statusWith(2)))

    expect(await screen.findByText(who)).toBeInTheDocument()
    const button = screen.getByRole("button", { name: "Promovat akci" })
    expect(button.nextElementSibling).toBe(screen.getByText("Zbývají ti 2"))
    expect(screen.queryByText(/Kč/)).not.toBeInTheDocument()
  })
})
