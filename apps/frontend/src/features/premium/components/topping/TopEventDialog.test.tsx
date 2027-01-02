import { useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { TopEventDialog } from "./TopEventDialog"

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string }).code,
}))
vi.mock("sonner", () => ({ toast }))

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
const balance = (fromPlan: number, purchased = 0, starter = 0) => ({
  fromPlan,
  starter,
  purchased,
  total: fromPlan + starter + purchased,
  refillsAt: fromPlan || purchased ? "2026-11-30T23:00:00.000Z" : null,
})
const state = (overrides: Record<string, unknown> = {}) => ({
  refusal: null,
  promotedUntil: null,
  endsAtIfToppedNow: "2026-12-02T10:00:00.000Z",
  toppings: balance(3),
  plan: "plus",
  ...overrides,
})
const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
const freeStatus = {
  plan: "free",
  plusValidUntil: null,
  toppings: balance(0),
  promotions: balance(0),
  starterMembersOnlyLeft: 0,
}
const payment = (product: string, status: "pending" | "confirmed") => ({
  id: "p1",
  product,
  amount: product === "topping" ? 49 : 99,
  status,
  eventId: "e1",
  createdAt: "2026-12-07T10:00:00.000Z",
  confirmedAt: status === "confirmed" ? "2026-12-07T10:00:00.000Z" : null,
})
/** The simulated payment's two calls, then the topping's: each by its URL. */
const postAnswers = (product: string, premium: Record<string, unknown>) => (url: string) =>
  url === "payments"
    ? answer(payment(product, "pending"))
    : url === "payments/p1/confirm"
      ? answer({ payment: payment(product, "confirmed"), premium: { ...freeStatus, ...premium } })
      : answer({ promotedUntil: "2026-12-02T10:00:00.000Z", source: "plan", toppings: balance(2) })
const fillCard = async () => {
  await userEvent.type(await screen.findByLabelText("Číslo karty *"), "4242424242424242")
  await userEvent.type(screen.getByLabelText("Platnost *"), "1234")
  await userEvent.type(screen.getByLabelText("CVC *"), "123")
}

const promotionState = (overrides: Record<string, unknown> = {}) => ({
  refusal: null,
  recommendedUntil: null,
  endsAtIfPromotedNow: "2026-12-02T10:00:00.000Z",
  promotions: balance(1),
  plan: "plus",
  ...overrides,
})

let toppingAnswer: () => unknown
let promotionAnswer: () => unknown
let statusAnswer: () => unknown
beforeEach(() => {
  statusAnswer = () => answer(freeStatus)
  toppingAnswer = () => answer(state())
  promotionAnswer = () => answer(promotionState())
  api.get
    .mockReset()
    .mockImplementation((url: string) =>
      url === "plans"
        ? answer(plans)
        : url === "premium/me"
          ? statusAnswer()
          : url === "events/e1/promotion"
            ? promotionAnswer()
            : toppingAnswer(),
    )
  api.post.mockReset().mockReturnValue(
    answer({
      promotedUntil: "2026-12-02T10:00:00.000Z",
      source: "plan",
      toppings: balance(2),
    }),
  )
  toast.success.mockReset()
})

/** The page keeps the dialog's state in the URL; here in a state, the same way. */
function Harness({
  isInitiallyOpen = false,
  onChange = vi.fn(),
  missingToMin = 0,
  initialTab,
}: {
  isInitiallyOpen?: boolean
  onChange?: (isNowOpen: boolean) => void
  missingToMin?: number
  initialTab?: "promotion" | "topping"
}) {
  const [isOpen, setIsOpen] = useState(isInitiallyOpen)
  return (
    <TopEventDialog
      eventId="e1"
      viewerId="org"
      activityName="Běh"
      missingToMin={missingToMin}
      initialTab={initialTab}
      isOpen={isOpen}
      onOpenChange={(isNowOpen) => {
        onChange(isNowOpen)
        setIsOpen(isNowOpen)
      }}
    />
  )
}

const renderDialog = (
  props: {
    isInitiallyOpen?: boolean
    onChange?: (open: boolean) => void
    missingToMin?: number
    initialTab?: "promotion" | "topping"
  } = {},
) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Harness {...props} />
    </QueryClientProvider>,
  )

describe("TopEventDialog (#69, PO 29. 11.)", () => {
  it("a topping left: „Použít 1 ze 3 topování?“, until when, Potvrdit / Zrušit", async () => {
    await renderDialog()
    await userEvent.click(screen.getByRole("button", { name: "Zviditelnit akci" }))

    const dialog = await screen.findByRole("dialog", { name: "Použít 1 ze 3 topování?" })
    expect(dialog).toHaveAccessibleDescription(
      "Akce bude nahoře do 2. 12. v 11:00. Do té doby bude mezi prvními v seznamu akcí ve své lokalitě a na úvodní stránce, se štítkem „Topováno“.",
    )
    expect(within(dialog).getByRole("button", { name: "Zrušit" })).toBeInTheDocument()
    // the kit's dialog keeps the focus inside
    expect(dialog.contains(document.activeElement)).toBe(true)
  })

  it("Potvrdit tops the event, says until when and closes", async () => {
    const onChange = vi.fn()
    await renderDialog({ isInitiallyOpen: true, onChange })

    await userEvent.click(await screen.findByRole("button", { name: "Potvrdit" }))

    expect(api.post).toHaveBeenCalledWith("events/e1/topping", {
      json: { expectedSource: "plan" },
    })
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Akce je topovaná do 2. 12. v 11:00."),
    )
    expect(onChange).toHaveBeenLastCalledWith(false)
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it.each([
    ["topping", "Potvrdit", "topování"],
    ["promotion", "Promovat", "promování"],
  ] as const)(
    "%s: the last free one went elsewhere, ask before spending a bought one",
    async (kind, button, word) => {
      let left = balance(0, 1, 1)
      toppingAnswer = () => answer(state({ toppings: left, plan: "free" }))
      promotionAnswer = () => answer(promotionState({ promotions: left, plan: "free" }))
      const changed = "Zůstatek se změnil. Nic se neodečetlo."
      api.post.mockImplementationOnce(() => {
        left = balance(0, 1)
        return {
          json: () =>
            Promise.reject(Object.assign(new Error(changed), { code: "CREDIT_SOURCE_CHANGED" })),
        }
      })
      await renderDialog({ isInitiallyOpen: true, initialTab: kind })
      const confirm = () => screen.findByRole("button", { name: button })
      const url = `events/e1/${kind}`

      expect(
        await screen.findByText(`Použije se ${word} zdarma. Máš 1 zdarma, 1 dokoupené.`),
      ).toBeVisible()
      await userEvent.click(await confirm())
      expect(await screen.findByText(changed)).toBeVisible()
      expect(
        await screen.findByText(`Použije se dokoupené ${word}. Máš 1 dokoupené.`),
      ).toBeVisible()
      expect(api.post).toHaveBeenCalledTimes(1)
      expect(api.post).toHaveBeenCalledWith(url, { json: { expectedSource: "starter" } })
      expect(toast.success).not.toHaveBeenCalled()

      const until = "2026-12-02T10:00:00.000Z"
      api.post.mockReturnValue(
        answer(
          kind === "topping"
            ? { promotedUntil: until, source: "purchased", toppings: balance(0) }
            : { recommendedUntil: until, source: "purchased", promotions: balance(0) },
        ),
      )
      await userEvent.click(await confirm())
      expect(api.post).toHaveBeenCalledTimes(2)
      expect(api.post).toHaveBeenLastCalledWith(url, { json: { expectedSource: "purchased" } })
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    },
  )

  it("Zrušit closes without topping", async () => {
    const onChange = vi.fn()
    await renderDialog({ isInitiallyOpen: true, onChange })

    await userEvent.click(await screen.findByRole("button", { name: "Zrušit" }))

    expect(api.post).not.toHaveBeenCalled()
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it("no topping on Free: Plus or one topping, and what Plus holds, all inside the dialog (PO 7. 12.)", async () => {
    toppingAnswer = () => answer(state({ toppings: balance(0), plan: "free" }))
    await renderDialog({ isInitiallyOpen: true })

    const dialog = await screen.findByRole("dialog", { name: "Topovat akci" })
    expect(
      await within(dialog).findByRole("button", { name: "Pořídit Plus · 149 Kč měsíčně" }),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole("button", { name: "Koupit 1 topování · 49 Kč" }),
    ).toBeInTheDocument()
    expect(within(dialog).queryByRole("link")).toBeNull()
    expect(within(dialog).getByText("Testovací platba, peníze se nestrhnou.")).toBeInTheDocument()
    // the „×“ alone closes an offer; „Zrušit“ belongs to a confirmation
    expect(within(dialog).queryByRole("button", { name: "Zrušit" })).toBeNull()
    expect(within(dialog).getByRole("button", { name: "Co obsahuje Plus" })).toBeInTheDocument()
    expect(
      within(dialog).getByText(
        /^Topovaná akce je až 3 dny mezi prvními v seznamu akcí ve své lokalitě a na úvodní stránce,/,
      ),
    ).toBeVisible()
  })

  it("names the last free topping in the confirmation, just like promotion", async () => {
    toppingAnswer = () => answer(state({ toppings: balance(0, 0, 1), plan: "free" }))
    await renderDialog({ isInitiallyOpen: true })

    expect(await screen.findByRole("dialog", { name: "Použít topování zdarma?" })).toBeVisible()
  })

  it("free ones left: how many, what comes after them, and what Plus holds in the dialog", async () => {
    toppingAnswer = () => answer(state({ toppings: balance(0, 0, 3), plan: "free" }))
    await renderDialog({ isInitiallyOpen: true })

    const dialog = await screen.findByRole("dialog", { name: "Použít 1 ze 3 topování?" })
    expect(
      await within(dialog).findByText(
        "Na začátek máš 3 topování zdarma. Až dojdou, další dokoupíš po 49 Kč, nebo si pořídíš Plus.",
      ),
    ).toBeVisible()
    expect(within(dialog).getByRole("button", { name: "Potvrdit" })).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole("button", { name: "Co obsahuje Plus" }))
    expect(await screen.findByRole("dialog", { name: "HobbyHub Plus" })).toBeInTheDocument()
  })

  it("Plus with free ones beside: which one goes, no way to Plus", async () => {
    toppingAnswer = () => answer(state({ toppings: balance(2, 0, 3) }))
    await renderDialog({ isInitiallyOpen: true })

    expect(
      await screen.findByText("Použije se topování z tarifu Plus. Máš 2 z tarifu Plus, 3 zdarma."),
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Co obsahuje Plus" })).not.toBeInTheDocument()
  })

  it("the month's 3 used on Plus: only one topping to buy, and when the 3 come back", async () => {
    toppingAnswer = () =>
      answer(
        state({
          toppings: {
            fromPlan: 0,
            starter: 0,
            purchased: 0,
            total: 0,
            refillsAt: "2026-11-30T23:00:00.000Z",
          },
          promotions: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
        }),
      )
    await renderDialog({ isInitiallyOpen: true })

    const dialog = await screen.findByRole("dialog", { name: "Topování ti došlo" })
    expect(dialog).toHaveAccessibleDescription(/Doplní se 1\. 12\. 2026 na 3\./)
    expect(within(dialog).queryByRole("button", { name: /Pořídit Plus/ })).not.toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: /Koupit 1 topování/ })).toBeInTheDocument()
  })

  it("the 3 used and Plus ending before the refill: when they come back once it is extended", async () => {
    toppingAnswer = () =>
      answer(state({ toppings: balance(0), refillsIfExtendedAt: "2026-12-22T10:00:00.000Z" }))
    await renderDialog({ isInitiallyOpen: true })

    const dialog = await screen.findByRole("dialog", { name: "Topování ti došlo" })
    await waitFor(() =>
      expect(dialog).toHaveAccessibleDescription(
        /Když Plus prodloužíš, 22\. 12\. 2026 budeš mít z Plus zase 3 topování a 1 promování\./,
      ),
    )
  })

  it("buys one topping in the dialog, then „Topovat akci“ asks to use it; the page never left", async () => {
    let toppings = balance(0)
    toppingAnswer = () => answer(state({ toppings, plan: "free" }))
    api.post.mockImplementation((url: string) => {
      if (url === "payments/p1/confirm") toppings = balance(0, 1)
      return postAnswers("topping", { toppings: balance(0, 1) })(url)
    })
    await renderDialog({ isInitiallyOpen: true })

    await userEvent.click(await screen.findByRole("button", { name: "Koupit 1 topování · 49 Kč" }))
    expect(await screen.findByRole("heading", { name: "Koupit topování" })).toHaveFocus()
    await fillCard()
    await userEvent.click(screen.getByRole("button", { name: "Zaplatit 49 Kč" }))

    expect(await screen.findByRole("heading", { name: "Zaplaceno" })).toHaveFocus()
    expect(api.post).toHaveBeenCalledWith("payments", {
      json: { product: "topping", eventId: "e1" },
    })
    expect(screen.getByText("Zbývá 1 topování.")).toBeVisible()
    await userEvent.click(screen.getByRole("button", { name: "Topovat akci" }))
    expect(await screen.findByRole("button", { name: "Potvrdit" })).toBeInTheDocument()
  })

  it("„Co obsahuje Plus“ opens HobbyHub Plus in the dialog; ← from the payment goes back to it", async () => {
    toppingAnswer = () => answer(state({ toppings: balance(0), plan: "free" }))
    await renderDialog({ isInitiallyOpen: true })

    await userEvent.click(await screen.findByRole("button", { name: "Co obsahuje Plus" }))
    const offer = await screen.findByRole("dialog", { name: "HobbyHub Plus" })
    expect(offer).toHaveAccessibleDescription("S Plus máš 3 topování každý měsíc v ceně.")
    expect(within(offer).getByRole("link", { name: "Všechny tarify" })).toHaveAttribute(
      "href",
      "/tarify",
    )
    await userEvent.click(within(offer).getByRole("radio", { name: /^Ročně/ }))
    await userEvent.click(within(offer).getByRole("button", { name: "Pořídit Plus" }))
    expect(await screen.findByRole("heading", { name: "Pořídit Plus" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Zaplatit 1 490 Kč" })).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Zpět" }))
    expect(await screen.findByRole("dialog", { name: "HobbyHub Plus" })).toBeInTheDocument()
  })

  it("topped already: until when, nothing to confirm", async () => {
    toppingAnswer = () =>
      answer(
        state({
          refusal: "ALREADY_PROMOTED",
          promotedUntil: "2026-12-01T09:00:00.000Z",
          endsAtIfToppedNow: null,
        }),
      )
    await renderDialog({ isInitiallyOpen: true })

    const dialog = await screen.findByRole("dialog", { name: "Akce je topovaná" })
    expect(dialog).toHaveAccessibleDescription(
      "Je nahoře v seznamech do 1. 12. v 10:00. Pak ji můžeš topovat znovu.",
    )
    expect(within(dialog).queryByRole("button", { name: "Potvrdit" })).not.toBeInTheDocument()
  })

  it("an event that isn't public (the API's EVENT_NOT_PUBLIC): why not, nothing to confirm or buy", async () => {
    toppingAnswer = () => answer(state({ refusal: "EVENT_NOT_PUBLIC", endsAtIfToppedNow: null }))
    await renderDialog({ isInitiallyOpen: true })

    const dialog = await screen.findByRole("dialog", { name: "Topovat nejde" })
    expect(dialog).toHaveAccessibleDescription(
      "Topovat jde jen veřejnou akci, jiné se v seznamech neukazují.",
    )
    expect(within(dialog).queryByRole("button", { name: "Potvrdit" })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole("link", { name: /Koupit|Pořídit/ })).not.toBeInTheDocument()
  })

  it("the promotion's error has the same way out as the topping's (QA-A129)", async () => {
    promotionAnswer = () => ({
      json: () => Promise.reject(new Error("Nepodařilo se spojit se serverem.")),
    })
    await renderDialog({ isInitiallyOpen: true, initialTab: "promotion" })

    expect(await screen.findByText("Promování se nepodařilo načíst")).toBeInTheDocument()
    // the dialog's cross and the footer's own button, as on the topping's tab
    expect(screen.getAllByRole("button", { name: "Zavřít" })).toHaveLength(2)
    expect(screen.getByRole("button", { name: "Zkusit znovu" })).toBeInTheDocument()
  })

  it("loading, then an error with a way to try again", async () => {
    let isFailing = true
    toppingAnswer = () =>
      isFailing
        ? { json: () => Promise.reject(new Error("Nepodařilo se spojit se serverem.")) }
        : answer(state())
    await renderDialog({ isInitiallyOpen: true })

    expect(screen.getByLabelText("Načítám topování")).toHaveAttribute("aria-busy", "true")
    expect(await screen.findByText("Topování se nepodařilo načíst")).toBeInTheDocument()

    isFailing = false
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(await screen.findByRole("dialog", { name: "Použít 1 ze 3 topování?" })).toBeVisible()
  })

  it("a refusal while confirming stays in the dialog", async () => {
    api.post.mockReturnValue({
      json: () =>
        Promise.reject(
          Object.assign(new Error("Akce už začala, topovat ji nejde."), {
            code: "EVENT_STARTED",
          }),
        ),
    })
    await renderDialog({ isInitiallyOpen: true })

    await userEvent.click(await screen.findByRole("button", { name: "Potvrdit" }))

    expect(await screen.findByText("Akce už začala, topovat ji nejde.")).toBeVisible()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })
})

describe("TopEventDialog: the offer for an event missing people", () => {
  it("how many are missing, what promoting costs and does; its button opens „Promovat“", async () => {
    await renderDialog({ missingToMin: 1 })

    const offer = screen.getByRole("region", { name: "Chybí ti 1 člověk do minima" })
    expect(
      await within(offer).findByText(
        "Promování ji ukáže lidem do 25 km, které baví běh. Sdílet odkaz je zdarma.",
      ),
    ).toBeInTheDocument()
    const button = within(offer).getByRole("button", { name: "Promovat akci" })
    expect(within(offer).getByText("99 Kč")).toBeInTheDocument()
    expect(button).toHaveAttribute("data-variant", "default")
    expect(screen.queryByRole("button", { name: "Zviditelnit akci" })).not.toBeInTheDocument()

    await userEvent.click(button)

    expect(await screen.findByRole("tab", { name: "Promovat", selected: true })).toBeInTheDocument()
  })

  it("with a promotion left its count instead of the price", async () => {
    statusAnswer = () => answer({ ...freeStatus, promotions: balance(0, 1) })
    await renderDialog({ missingToMin: 2 })

    expect(await screen.findByText("Zbývá ti 1")).toBeInTheDocument()
  })

  it("the balance can't be read: what promoting does, neither a price nor a balance, and the way in", async () => {
    statusAnswer = () => ({ json: () => Promise.reject(new Error("offline")) })
    await renderDialog({ missingToMin: 2 })

    expect(
      await screen.findByText(
        "Promování ji ukáže lidem do 25 km, které baví běh. Sdílet odkaz je zdarma.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Kč|Zbýv/)).not.toBeInTheDocument()
    // the dialog asks for its own state, so it says what the card couldn't
    await userEvent.click(screen.getByRole("button", { name: "Promovat akci" }))
    expect(await screen.findByRole("tab", { name: "Promovat", selected: true })).toBeInTheDocument()
  })
})

describe("TopEventDialog: promování (#104, US-15)", () => {
  it("an event missing people opens on „Promovat“: why, to whom, until when", async () => {
    await renderDialog({ isInitiallyOpen: true, missingToMin: 2 })

    const dialog = await screen.findByRole("dialog", { name: "Použít tvoje poslední promování?" })
    expect(
      within(dialog).getByRole("tab", { name: "Promovat", selected: true }),
    ).toBeInTheDocument()
    expect(dialog).toHaveAccessibleDescription(
      "Akci chybí 2 lidé. Ukážeme ji se štítkem „Promováno“ lidem, kteří mají její aktivitu v zájmech a bydlí do 25 km, a jednou jim o ní dáme vědět. Akce bude promovaná do 2. 12. v 11:00.",
    )
    // one button opened it: topping is the other tab, not a second call to action
    expect(within(dialog).getByRole("tab", { name: "Topovat" })).toBeInTheDocument()
  })

  it("the free promotion: asked as free, with what comes after it", async () => {
    promotionAnswer = () => answer(promotionState({ promotions: balance(0, 0, 1), plan: "free" }))
    await renderDialog({ isInitiallyOpen: true, initialTab: "promotion" })

    expect(
      await screen.findByRole("dialog", { name: "Použít promování zdarma?" }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText(
        "Na začátek máš 1 promování zdarma. Další dokoupíš za 99 Kč, nebo si pořídíš Plus.",
      ),
    ).toBeVisible()
  })

  it("asked for topping by a link, an event missing people still opens on „Topovat“ (review #579)", async () => {
    await renderDialog({ isInitiallyOpen: true, missingToMin: 2, initialTab: "topping" })

    expect(await screen.findByRole("tab", { name: "Topovat" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  it("an event that has its people opens on topping, promoting is one tab away", async () => {
    await renderDialog({ isInitiallyOpen: true })

    const tab = await screen.findByRole("tab", { name: "Promovat" })
    expect(tab).toHaveAttribute("aria-selected", "false")
    await userEvent.click(tab)
    expect(
      await screen.findByRole("dialog", { name: "Použít tvoje poslední promování?" }),
    ).toBeInTheDocument()
  })

  it("Promovat promotes, says until when and closes", async () => {
    api.post.mockReturnValue(
      answer({
        recommendedUntil: "2026-12-02T10:00:00.000Z",
        source: "plan",
        promotions: balance(0),
      }),
    )
    const onChange = vi.fn()
    await renderDialog({ isInitiallyOpen: true, missingToMin: 1, onChange })

    await userEvent.click(await screen.findByRole("button", { name: "Promovat" }))

    expect(api.post).toHaveBeenCalledWith("events/e1/promotion", {
      json: { expectedSource: "plan" },
    })
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Akce je promovaná do 2. 12. v 11:00."),
    )
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it("none left on Free: Plus or one promotion, paid for in the dialog, then „Promovat akci“", async () => {
    let promotions = balance(0)
    promotionAnswer = () => answer(promotionState({ promotions, plan: "free" }))
    api.post.mockImplementation((url: string) => {
      if (url === "payments/p1/confirm") promotions = balance(1)
      return postAnswers("plus", {
        plan: "plus",
        plusValidUntil: "2027-01-07T10:00:00.000Z",
        toppings: balance(3),
        promotions: balance(1),
      })(url)
    })
    await renderDialog({ isInitiallyOpen: true, missingToMin: 3 })

    expect(
      await screen.findByRole("button", { name: /Koupit 1 promování · 99\sKč/ }),
    ).toBeInTheDocument()
    // nothing to cancel yet: the cross closes it
    expect(screen.queryByRole("button", { name: "Zrušit" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: /Pořídit Plus/ }))
    // straight from the choice: the period is picked in the payment
    expect(await screen.findByRole("radio", { name: "Měsíčně" })).toBeChecked()
    // while buying the tabs step aside: switching them can't drop the payment (review #727)
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument()
    await fillCard()
    await userEvent.click(screen.getByRole("button", { name: "Zaplatit 149 Kč" }))

    expect(
      await screen.findByText("Plus máš do 7. 1. 2027. Zbývají 3 topování. Zbývá 1 promování."),
    ).toBeVisible()
    await userEvent.click(screen.getByRole("button", { name: "Promovat akci" }))
    expect(await screen.findByRole("button", { name: "Promovat" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Promovat", selected: true })).toBeInTheDocument()
  })

  it("a purchase started on the tab picked by hand comes back to that tab (review #727)", async () => {
    let promotions = balance(0)
    promotionAnswer = () => answer(promotionState({ promotions, plan: "free" }))
    api.post.mockImplementation((url: string) => {
      if (url === "payments/p1/confirm") promotions = balance(1)
      return postAnswers("promotion", { ...freeStatus, promotions: balance(1) })(url)
    })
    await renderDialog({ isInitiallyOpen: true })

    await userEvent.click(await screen.findByRole("tab", { name: "Promovat" }))
    await userEvent.click(await screen.findByRole("button", { name: /Koupit 1 promování/ }))
    await fillCard()
    await userEvent.click(screen.getByRole("button", { name: /^Zaplatit 99/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Promovat akci" }))

    expect(await screen.findByRole("tab", { name: "Promovat", selected: true })).toBeInTheDocument()
  })

  it("already promoted: until when, nothing to spend", async () => {
    promotionAnswer = () =>
      answer(
        promotionState({
          refusal: "ALREADY_RECOMMENDED",
          recommendedUntil: "2026-12-02T10:00:00.000Z",
          endsAtIfPromotedNow: null,
        }),
      )
    await renderDialog({ isInitiallyOpen: true, missingToMin: 1 })

    expect(
      await screen.findByRole("dialog", { name: "Akce je promovaná" }),
    ).toHaveAccessibleDescription(
      "Lidé se stejným zájmem v okolí ji vidí se štítkem „Promováno“ do 2. 12. v 11:00.",
    )
    expect(screen.queryByRole("button", { name: "Promovat" })).not.toBeInTheDocument()
  })
})
