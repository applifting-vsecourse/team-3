import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import { SETTLE_POLL_LIMIT, settledPaymentQueryOptions } from "@/features/premium/hooks/useCheckout"

import { PaidPage } from "./PaidPage"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string } | null)?.code,
}))

const plans = {
  prices: { plus: 99, plus_year: 990, topping: 49, promotion: 99 },
  plusToppingsPerMonth: 3,
  starterToppings: 3,
  starterPromotions: 1,
  starterMembersOnlyEvents: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 20, plus: 50 },
}
const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
const settled = (
  state: "paid" | "waiting" | "cancelled" | "failed" | "unpaid",
  product: "plus" | "plus_year" | "topping" | "promotion" = "promotion",
  eventId: string | null = null,
) => {
  const isPaid = state === "paid"
  const isPlus = product === "plus" || product === "plus_year"
  return {
    state,
    payment: {
      id: "p1",
      product,
      amount: plans.prices[product],
      status: isPaid ? "confirmed" : "pending",
      eventId,
      createdAt: "2026-12-31T10:00:00.000Z",
      confirmedAt: isPaid ? "2026-12-31T10:01:00.000Z" : null,
    },
    premium: {
      plan: isPaid && isPlus ? "plus" : "free",
      starterMembersOnlyLeft: 0,
      plusValidUntil: isPaid && isPlus ? "2027-01-31T10:00:00.000Z" : null,
      toppings: {
        starter: 0,
        fromPlan: isPaid && isPlus ? 3 : 0,
        purchased: isPaid && product === "topping" ? 1 : 0,
        total: isPaid && isPlus ? 3 : isPaid && product === "topping" ? 1 : 0,
        refillsAt: null,
      },
      promotions: {
        starter: 0,
        fromPlan: isPaid && isPlus ? 1 : 0,
        purchased: isPaid && product === "promotion" ? 1 : 0,
        total: isPaid && isPlus ? 1 : isPaid && product === "promotion" ? 1 : 0,
        refillsAt: null,
      },
    },
  }
}

beforeEach(() => {
  api.get.mockReset().mockImplementation(() => answer(plans))
  api.post.mockReset()
})

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
/** Paid once, and today's status no longer holds it: Plus ran out, none of that kind is left. */
const paidLongAgo = (product: "plus" | "promotion", eventId: string | null = null) => {
  const paid = settled("paid", product, eventId)
  return { ...paid, premium: settled("waiting", product).premium }
}

const renderPage = (
  props: {
    paymentId?: string
    origin?: "plans" | "partners" | "event" | "topping" | "promotion" | "profile"
  } = {},
  client = newClient(),
) =>
  renderWithRouter(
    <QueryClientProvider client={client}>
      <PaidPage
        viewerId="u1"
        viewerName="Jana Nováková"
        paymentId={"paymentId" in props ? props.paymentId : "p1"}
        origin={props.origin}
      />
    </QueryClientProvider>,
  )

describe("PaidPage", () => {
  it("asks the server about the payment from the address and claims nothing before it answers", async () => {
    api.post.mockReturnValue({ json: () => new Promise(() => undefined) })
    await renderPage()
    expect(api.post).toHaveBeenCalledWith("payments/p1/settle")
    expect(screen.getByRole("heading", { name: "Čekáme na potvrzení platby" })).toBeVisible()
    expect(document.querySelector('[data-slot="paid-confetti"]')).toBeNull()
  })

  it("waiting: no confetti, the sentence and „Zkontrolovat znovu“ asks again", async () => {
    api.post.mockReturnValue(answer(settled("waiting")))
    await renderPage()
    expect(
      await screen.findByText("Většinou to trvá pár vteřin. Stránka se sama obnoví."),
    ).toBeVisible()
    expect(document.querySelector('[data-slot="paid-confetti"]')).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Zkontrolovat znovu" }))
    expect(api.post).toHaveBeenCalledTimes(2)
  })

  it("the last automatic check leaves a manual retry that can still confirm payment", async () => {
    const client = newClient()
    const { queryKey } = settledPaymentQueryOptions("p1", "u1")
    for (let i = 1; i < SETTLE_POLL_LIMIT; i++) {
      client.setQueryData([...queryKey], settled("waiting"))
    }
    api.post.mockReturnValue(answer(settled("waiting")))
    await renderPage({}, client)
    expect(await screen.findByText(/Stránka se už sama neobnovuje/)).toBeVisible()
    expect(api.post).toHaveBeenCalledTimes(1)
    api.post.mockReturnValue(answer(settled("paid", "plus")))
    await userEvent.click(screen.getByRole("button", { name: "Zkontrolovat znovu" }))
    expect(await screen.findByRole("heading", { name: "Máš HobbyHub Plus" })).toBeVisible()
    expect(api.post).toHaveBeenCalledTimes(2)
  })

  it("Plus from /tarify: the avatar with the crown, until when, what Plus gives and the two ways on", async () => {
    api.post.mockReturnValue(answer(settled("paid", "plus")))
    await renderPage({ origin: "plans" })
    expect(await screen.findByRole("heading", { name: "Máš HobbyHub Plus" })).toBeVisible()
    expect(document.querySelector('[data-slot="paid-avatar"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="paid-confetti"]')).not.toBeNull()
    // the crown stands over the avatar, and Plus is one sentence, not a list
    const badge = document.querySelector('[data-slot="paid-avatar"]')
    expect(badge?.firstElementChild).toHaveAttribute("data-slot", "paid-crown")
    expect(await screen.findByText("Čekají na tebe 3 topování a 1 promování.")).toBeVisible()
    expect(screen.queryByRole("list")).toBeNull()
    const main = screen.getByRole("link", { name: "Podívat se, co s Plus umíš" })
    const back = screen.getByRole("link", { name: "Vrátit se zpátky" })
    expect(main).toHaveAttribute("href", "/profil")
    expect(back).toHaveAttribute("href", "/tarify")
    // the main one comes first
    expect(main.compareDocumentPosition(back) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText("Testovací platba, peníze se nestrhly.")).toBeVisible()
  })

  it("Plus from Najdi parťáka names that benefit and leads back there", async () => {
    api.post.mockReturnValue(answer(settled("paid", "plus")))
    await renderPage({ origin: "partners" })
    expect(await screen.findByRole("link", { name: "Vrátit se zpátky" })).toHaveAttribute(
      "href",
      "/partaci",
    )
    expect(screen.getByRole("link", { name: "Podívat se, co s Plus umíš" })).toBeVisible()
    expect(await screen.findByText("Teď můžeš přidat až 50 lidí denně.")).toBeVisible()
  })

  it.each([
    ["topping", "/akce/e1?topovat=1"],
    ["promotion", "/akce/e1?propagovat=1"],
  ] as const)("Plus bought on the %s tab: Plus first, back on that tab", async (origin, href) => {
    api.post.mockReturnValue(answer(settled("paid", "plus", "e1")))
    await renderPage({ origin })
    expect(await screen.findByRole("link", { name: "Podívat se, co s Plus umíš" })).toBeVisible()
    expect(screen.getByRole("link", { name: "Vrátit se zpátky" })).toHaveAttribute("href", href)
    expect(screen.queryByText(/stačí to potvrdit/)).toBeNull()
  })

  it("Plus from nowhere known leads back to Akce", async () => {
    api.post.mockReturnValue(answer(settled("paid", "plus")))
    await renderPage()
    expect(await screen.findByRole("link", { name: "Vrátit se zpátky" })).toHaveAttribute(
      "href",
      "/akce",
    )
  })

  it("one promotion from an event: the tick only, what was paid, and the confirmation is still to do", async () => {
    api.post.mockReturnValue(answer(settled("paid", "promotion", "e1")))
    api.get.mockImplementation(() =>
      answer({
        refusal: null,
        recommendedUntil: null,
        endsAtIfPromotedNow: null,
        promotions: settled("paid").premium.promotions,
        plan: "free",
      }),
    )
    await renderPage({ origin: "event" })
    expect(await screen.findByRole("heading", { name: "Máš 1 promování" })).toBeVisible()
    expect(screen.getByText(/^Zaplaceno, 99\sKč\.$/)).toBeVisible()
    expect(document.querySelector('[data-slot="paid-tick"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="paid-avatar"]')).toBeNull()
    expect(await screen.findByText("Akce ještě promovaná není, stačí to potvrdit.")).toBeVisible()
    expect(api.get).toHaveBeenCalledWith("events/e1/promotion")
    expect(screen.getByRole("link", { name: "Promovat akci" })).toBeVisible()
    expect(screen.getByRole("link", { name: "Zpět na akci" })).toHaveAttribute("href", "/akce/e1")
  })

  it("a year of Plus uses the monthly allowance from the plans", async () => {
    api.post.mockReturnValue(answer(settled("paid", "plus_year")))
    api.get.mockImplementation(() => answer({ ...plans, plusToppingsPerMonth: 4 }))
    await renderPage({ origin: "plans" })
    expect(
      await screen.findByText("Každý měsíc na tebe čekají 4 topování a 1 promování."),
    ).toBeVisible()
  })

  it("a reopened receipt never promises credits that were already spent", async () => {
    const data = settled("paid", "plus")
    data.premium.promotions.fromPlan = 0
    data.premium.promotions.total = 0
    api.post.mockReturnValue(answer(data))
    await renderPage({ origin: "plans" })
    expect(await screen.findByText("Zbývají 3 topování.")).toBeVisible()
    expect(screen.queryByText(/Čekají na tebe/)).toBeNull()
  })

  it("an event already promoted offers a return, no second confirmation", async () => {
    api.post.mockReturnValue(answer(settled("paid", "promotion", "e1")))
    api.get.mockImplementation(() =>
      answer({
        refusal: "ALREADY_RECOMMENDED",
        recommendedUntil: "2027-01-03T10:00:00Z",
        endsAtIfPromotedNow: null,
        promotions: settled("paid").premium.promotions,
        plan: "free",
      }),
    )
    await renderPage({ origin: "promotion" })
    expect(await screen.findByText("Akce už je promovaná.")).toBeVisible()
    expect(screen.queryByRole("link", { name: "Promovat akci" })).toBeNull()
    expect(screen.getByRole("link", { name: "Zpět na akci" })).toHaveAttribute("href", "/akce/e1")
  })

  it.each([
    ["promotion", "promování"],
    ["topping", "topování"],
  ] as const)(
    "the %s balance reached zero between the receipt and the event check",
    async (product, name) => {
      api.post.mockReturnValue(answer(settled("paid", product, "e1")))
      const empty = settled("waiting").premium
      api.get.mockImplementation(() =>
        answer({
          refusal: null,
          plan: "free",
          recommendedUntil: null,
          endsAtIfPromotedNow: null,
          promotions: empty.promotions,
          promotedUntil: null,
          endsAtIfToppedNow: null,
          toppings: empty.toppings,
        }),
      )

      await renderPage({ origin: product })

      expect(
        await screen.findByRole("heading", { name: "Platba za " + name + " proběhla" }),
      ).toBeVisible()
      expect(screen.queryByRole("link", { name: /Promovat akci|Topovat akci/ })).toBeNull()
      expect(screen.getByRole("link", { name: "Vrátit se zpátky" })).toHaveAttribute(
        "href",
        "/akce/e1",
      )
      expect(document.querySelector('[data-slot="paid-confetti"]')).toBeNull()
    },
  )

  it.each([
    ["topping", "NOT_ORGANIZER"],
    ["promotion", "EVENT_NOT_FOUND"],
  ] as const)(
    "a %s payment whose event now answers %s leads only to my events",
    async (product, code) => {
      api.post.mockReturnValue(answer(settled("paid", product, "e1")))
      api.get.mockReturnValue({
        json: () => Promise.reject(Object.assign(new Error("Unavailable"), { code })),
      })

      await renderPage({ origin: product })

      expect(await screen.findByRole("link", { name: "Moje akce" })).toHaveAttribute(
        "href",
        "/moje/akce",
      )
      expect(screen.getAllByRole("link")).toHaveLength(1)
      expect(screen.getByText(/Kredit můžeš využít u jiné akce/)).toBeVisible()
    },
  )

  it("a second tab used the last credit on another event while this receipt stayed open", async () => {
    api.post.mockReturnValue(answer(settled("paid", "promotion", "e1")))
    let balance = settled("paid").premium.promotions
    api.get.mockImplementation(() =>
      answer({
        refusal: null,
        plan: "free",
        recommendedUntil: null,
        endsAtIfPromotedNow: null,
        promotions: balance,
      }),
    )
    const view = await renderPage({ origin: "promotion" })
    try {
      expect(await screen.findByText("Akce ještě promovaná není, stačí to potvrdit.")).toBeVisible()
      act(() => focusManager.setFocused(false))
      balance = settled("waiting").premium.promotions
      act(() => focusManager.setFocused(true))

      expect(
        await screen.findByRole("heading", { name: "Platba za promování proběhla" }),
      ).toBeVisible()
      expect(screen.queryByRole("link", { name: "Promovat akci" })).toBeNull()
      expect(screen.queryByText(/stačí to potvrdit/)).toBeNull()
    } finally {
      view.unmount()
      focusManager.setFocused(undefined)
    }
  })

  it("a missing event and no credit left offer no credit or inaccessible link", async () => {
    api.post.mockReturnValue(answer(paidLongAgo("promotion", "e1")))
    api.get.mockReturnValue({
      json: () => Promise.reject(Object.assign(new Error("Missing"), { code: "EVENT_NOT_FOUND" })),
    })
    await renderPage({ origin: "promotion" })
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Vrátit se zpátky" })).toHaveAttribute(
        "href",
        "/moje/akce",
      ),
    )
    expect(screen.queryByText(/Kredit|Máš/)).toBeNull()
  })

  it.each([
    ["plus", "Máš HobbyHub Plus", "Platba za HobbyHub Plus proběhla"],
    ["promotion", "Máš 1 promování", "Platba za promování proběhla"],
  ] as const)(
    "returning to a tab refreshes the %s receipt without a remount",
    async (product, before, after) => {
      const client = newClient()
      api.post.mockReturnValue(answer(settled("paid", product)))
      const view = await renderPage({ origin: "plans" }, client)
      try {
        expect(await screen.findByRole("heading", { name: before })).toBeVisible()
        act(() => focusManager.setFocused(false))
        api.post.mockReturnValue(answer(paidLongAgo(product)))
        act(() => focusManager.setFocused(true))

        expect(await screen.findByRole("heading", { name: after })).toBeVisible()
        expect(api.post).toHaveBeenCalledTimes(2)
        expect(client.getQueryData(premiumKeys.status("u1"))).toMatchObject({
          plan: "free",
          promotions: { total: 0 },
        })
        expect(document.querySelector('[data-slot="paid-crown"]')).toBeNull()
        expect(document.querySelector('[data-slot="paid-confetti"]')).toBeNull()
        expect(screen.getAllByRole("link")).toHaveLength(1)
        expect(screen.getByRole("link", { name: "Vrátit se zpátky" })).toBeVisible()
      } finally {
        view.unmount()
        focusManager.setFocused(undefined)
      }
    },
  )

  it("when the organizer status fails nothing claims the event is not topped", async () => {
    api.post.mockReturnValue(answer(settled("paid", "topping", "e1")))
    api.get.mockRejectedValue(new Error("offline"))
    await renderPage({ origin: "topping" })
    expect(await screen.findByText("Topování potvrdíš v detailu akce.")).toBeVisible()
    expect(api.get).toHaveBeenCalledWith("events/e1/topping")
    expect(screen.queryByText(/ještě topovaná není/)).toBeNull()
  })

  it.each([
    ["cancelled", "Platba se nedokončila"],
    ["failed", "Platbu se nepodařilo potvrdit"],
    ["unpaid", "Tahle platba ještě neproběhla"],
  ] as const)("%s: says so, celebrates nothing", async (state, title) => {
    api.post.mockReturnValue(answer(settled(state)))
    await renderPage()
    expect(await screen.findByRole("heading", { name: title })).toBeVisible()
    expect(document.querySelector('[data-slot="paid-confetti"]')).toBeNull()
    expect(screen.queryByText(/Máš /)).toBeNull()
  })

  it("someone else's or an unknown payment, or no payment in the address, shows nothing of it", async () => {
    const missing = Object.assign(new Error("Platba neexistuje."), { code: "PAYMENT_NOT_FOUND" })
    api.post.mockReturnValue({ json: () => Promise.reject(missing) })
    await renderPage()
    expect(await screen.findByRole("heading", { name: "Platbu se nepodařilo najít" })).toBeVisible()

    api.post.mockClear()
    await renderPage({ paymentId: undefined })
    expect(api.post).not.toHaveBeenCalled()
  })

  it("no connection: the same payment is checked again, no way to a new purchase", async () => {
    api.post.mockReturnValue({ json: () => Promise.reject(new Error("offline")) })
    await renderPage()
    expect(
      await screen.findByRole("heading", { name: "Platbu se teď nepodařilo ověřit" }),
    ).toBeVisible()
    expect(screen.queryByRole("link")).toBeNull()
    expect(screen.queryByText(/nestrhli|nepřipsali|nepodařilo najít/)).toBeNull()

    api.post.mockReturnValue(answer(settled("paid", "plus")))
    await userEvent.click(screen.getByRole("button", { name: "Zkontrolovat znovu" }))
    expect(await screen.findByRole("heading", { name: "Máš HobbyHub Plus" })).toBeVisible()
    expect(api.post.mock.calls).toEqual([["payments/p1/settle"], ["payments/p1/settle"]])
  })

  it("the connection dropped between two checks: still waiting; on the last one it says so", async () => {
    const client = newClient()
    const { queryKey } = settledPaymentQueryOptions("p1", "u1")
    for (let i = 1; i < SETTLE_POLL_LIMIT - 1; i++) {
      client.setQueryData([...queryKey], settled("waiting"))
    }
    api.post.mockReturnValue({ json: () => Promise.reject(new Error("offline")) })
    await renderPage({}, client)
    await waitFor(() => expect(client.isFetching()).toBe(0))
    expect(screen.getByRole("heading", { name: "Čekáme na potvrzení platby" })).toBeVisible()

    await userEvent.click(screen.getByRole("button", { name: "Zkontrolovat znovu" }))
    expect(
      await screen.findByRole("heading", { name: "Platbu se teď nepodařilo ověřit" }),
    ).toBeVisible()
    expect(api.post).toHaveBeenCalledTimes(2)
  })

  describe("opened again later", () => {
    it("asks the server once more and neither shows nor writes the answer kept from before", async () => {
      const client = newClient()
      api.post.mockReturnValue(answer(settled("paid", "plus")))
      const first = await renderPage({ origin: "plans" }, client)
      expect(await screen.findByRole("heading", { name: "Máš HobbyHub Plus" })).toBeVisible()
      first.unmount()

      // meanwhile the status moved on; the server is slow to answer the second visit
      const today = paidLongAgo("plus").premium
      client.setQueryData(premiumKeys.status("u1"), today)
      api.post.mockClear().mockReturnValue({ json: () => new Promise(() => undefined) })
      await renderPage({ origin: "plans" }, client)

      expect(api.post).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole("heading", { name: "Máš HobbyHub Plus" })).toBeNull()
      expect(document.querySelector('[data-slot="paid-crown"]')).toBeNull()
      // the kept answer said „plus“
      expect(client.getQueryData(premiumKeys.status("u1"))).toEqual(today)
      expect(today.plan).toBe("free")
    })

    it("the second ask fails: the problem is shown and the kept answer overwrites nothing", async () => {
      const client = newClient()
      api.post.mockReturnValue(answer(settled("paid", "plus")))
      const first = await renderPage({ origin: "plans" }, client)
      expect(await screen.findByRole("heading", { name: "Máš HobbyHub Plus" })).toBeVisible()
      first.unmount()

      const today = paidLongAgo("plus").premium
      client.setQueryData(premiumKeys.status("u1"), today)
      api.post.mockClear().mockReturnValue({ json: () => Promise.reject(new Error("down")) })
      await renderPage({ origin: "plans" }, client)

      expect(
        await screen.findByRole("heading", { name: "Platbu se teď nepodařilo ověřit" }),
      ).toBeVisible()
      expect(api.post).toHaveBeenCalledTimes(1)
      expect(screen.queryByText(/Máš /)).toBeNull()
      // the kept answer said „plus“
      expect(client.getQueryData(premiumKeys.status("u1"))).toEqual(today)
      expect(today.plan).toBe("free")
    })

    it("Plus that ran out: what was paid, no crown, no confetti and only the way back", async () => {
      const client = newClient()
      api.post.mockReturnValue(answer(settled("paid", "plus")))
      const first = await renderPage({ origin: "plans" }, client)
      expect(await screen.findByRole("heading", { name: "Máš HobbyHub Plus" })).toBeVisible()
      first.unmount()

      api.post.mockClear().mockReturnValue(answer(paidLongAgo("plus")))
      await renderPage({ origin: "plans" }, client)

      expect(
        await screen.findByRole("heading", { name: "Platba za HobbyHub Plus proběhla" }),
      ).toBeVisible()
      expect(screen.getByText(/^Zaplaceno, 99\sKč\. Teď už Plus neplatí\.$/)).toBeVisible()
      expect(screen.queryByText(/Máš /)).toBeNull()
      expect(document.querySelector('[data-slot="paid-avatar"]')).toBeNull()
      expect(document.querySelector('[data-slot="paid-confetti"]')).toBeNull()
      expect(screen.queryByRole("link", { name: "Podívat se, co s Plus umíš" })).toBeNull()
      expect(screen.getByRole("link", { name: "Vrátit se zpátky" })).toHaveAttribute(
        "href",
        "/tarify",
      )
      // once per visit, no loop
      expect(api.post).toHaveBeenCalledTimes(1)
      expect(client.getQueryData(premiumKeys.status("u1"))).toMatchObject({ plan: "free" })
    })

    it("a promotion with none left: what was paid, nothing to confirm or buy, no word on where it went", async () => {
      api.post.mockReturnValue(answer(paidLongAgo("promotion", "e1")))
      await renderPage({ origin: "promotion" })

      expect(
        await screen.findByRole("heading", { name: "Platba za promování proběhla" }),
      ).toBeVisible()
      expect(screen.getByText(/^Zaplaceno, 99\sKč\.$/)).toBeVisible()
      expect(screen.queryByText(/Máš |využi|spotřeb|použi/i)).toBeNull()
      expect(screen.queryByText(/Samotný nákup/)).toBeNull()
      expect(screen.queryByRole("link", { name: "Promovat akci" })).toBeNull()
      expect(document.querySelector('[data-slot="paid-confetti"]')).toBeNull()
      expect(screen.getByRole("link", { name: "Vrátit se zpátky" })).toHaveAttribute(
        "href",
        "/akce/e1",
      )
    })

    it("still held: the same as right after paying, asked once more", async () => {
      const client = newClient()
      api.post.mockReturnValue(answer(settled("paid", "plus")))
      const first = await renderPage({ origin: "plans" }, client)
      expect(await screen.findByRole("heading", { name: "Máš HobbyHub Plus" })).toBeVisible()
      first.unmount()

      await renderPage({ origin: "plans" }, client)
      expect(await screen.findByRole("heading", { name: "Máš HobbyHub Plus" })).toBeVisible()
      expect(document.querySelector('[data-slot="paid-crown"]')).not.toBeNull()
      expect(screen.getByRole("link", { name: "Podívat se, co s Plus umíš" })).toBeVisible()
      expect(api.post).toHaveBeenCalledTimes(2)
    })
  })
})
