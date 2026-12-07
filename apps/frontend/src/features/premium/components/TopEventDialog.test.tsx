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
  prices: { plus: 99, topping: 49, promotion: 99 },
  plusToppingsPerMonth: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 20, plus: 50 },
}
const balance = (fromPlan: number, purchased = 0) => ({
  fromPlan,
  purchased,
  total: fromPlan + purchased,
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
beforeEach(() => {
  toppingAnswer = () => answer(state())
  promotionAnswer = () => answer(promotionState())
  api.get
    .mockReset()
    .mockImplementation((url: string) =>
      url === "plans"
        ? answer(plans)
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
      isPromoted={false}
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
      "Akce bude nahoře do 2. 12. v 11:00. Do té doby bude první v seznamu akcí ve své lokalitě a na úvodní stránce, se štítkem „Topováno“.",
    )
    expect(within(dialog).getByRole("button", { name: "Zrušit" })).toBeInTheDocument()
    // the kit's dialog keeps the focus inside
    expect(dialog.contains(document.activeElement)).toBe(true)
  })

  it("Potvrdit tops the event, says until when and closes", async () => {
    const onChange = vi.fn()
    await renderDialog({ isInitiallyOpen: true, onChange })

    await userEvent.click(await screen.findByRole("button", { name: "Potvrdit" }))

    expect(api.post).toHaveBeenCalledWith("events/e1/topping")
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Akce je topovaná do 2. 12. v 11:00."),
    )
    expect(onChange).toHaveBeenLastCalledWith(false)
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("Zrušit closes without topping", async () => {
    const onChange = vi.fn()
    await renderDialog({ isInitiallyOpen: true, onChange })

    await userEvent.click(await screen.findByRole("button", { name: "Zrušit" }))

    expect(api.post).not.toHaveBeenCalled()
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it("no topping on Free: Plus or one topping, both to the payment and back to this event", async () => {
    toppingAnswer = () => answer(state({ toppings: balance(0), plan: "free" }))
    await renderDialog({ isInitiallyOpen: true })

    const dialog = await screen.findByRole("dialog", { name: "Topovat akci" })
    expect(
      await within(dialog).findByRole("link", { name: "Pořídit Plus · 99 Kč měsíčně" }),
    ).toHaveAttribute("href", "/platba?produkt=plus&akce=e1")
    expect(within(dialog).getByRole("link", { name: "Koupit 1 topování · 49 Kč" })).toHaveAttribute(
      "href",
      "/platba?produkt=topovani&akce=e1",
    )
    expect(within(dialog).getByText(/^Platba je jen simulovaná, nic se neplatí\./)).toBeVisible()
    // what Plus holds, before paying for it (review #567)
    expect(within(dialog).getByRole("link", { name: "Co obsahuje Plus" })).toHaveAttribute(
      "href",
      "/tarify",
    )
    expect(
      within(dialog).getByText(
        /^Topovaná akce je 3 dny první v seznamu akcí ve své lokalitě a na úvodní stránce,/,
      ),
    ).toBeVisible()
  })

  it("the month's 3 used on Plus: only one topping to buy, and when the 3 come back", async () => {
    toppingAnswer = () =>
      answer(
        state({
          toppings: { fromPlan: 0, purchased: 0, total: 0, refillsAt: "2026-11-30T23:00:00.000Z" },
          promotions: { fromPlan: 0, purchased: 0, total: 0, refillsAt: null },
        }),
      )
    await renderDialog({ isInitiallyOpen: true })

    const dialog = await screen.findByRole("dialog", { name: "Topování ti došlo" })
    expect(dialog).toHaveAccessibleDescription(/Doplní se 1\. 12\. 2026 na 3\./)
    expect(within(dialog).queryByRole("link", { name: /Pořídit Plus/ })).not.toBeInTheDocument()
    expect(within(dialog).getByRole("link", { name: /Koupit 1 topování/ })).toBeInTheDocument()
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

    expect(await screen.findByText("Propagaci se nepodařilo načíst")).toBeInTheDocument()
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

describe("TopEventDialog: propagace (#104, US-15)", () => {
  it("an event missing people opens on „Propagovat“: why, to whom, until when", async () => {
    await renderDialog({ isInitiallyOpen: true, missingToMin: 2 })

    const dialog = await screen.findByRole("dialog", { name: "Použít tvoji poslední propagaci?" })
    expect(
      within(dialog).getByRole("tab", { name: "Propagovat", selected: true }),
    ).toBeInTheDocument()
    expect(dialog).toHaveAccessibleDescription(
      "Akci chybí 2 lidé. Ukážeme ji se štítkem „Propagováno“ lidem, kteří mají její aktivitu v zájmech a bydlí do 25 km, a jednou jim o ní dáme vědět. Akce bude propagovaná do 2. 12. v 11:00.",
    )
    // one button opened it: topping is the other tab, not a second call to action
    expect(within(dialog).getByRole("tab", { name: "Topovat" })).toBeInTheDocument()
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

    const tab = await screen.findByRole("tab", { name: "Propagovat" })
    expect(tab).toHaveAttribute("aria-selected", "false")
    await userEvent.click(tab)
    expect(
      await screen.findByRole("dialog", { name: "Použít tvoji poslední propagaci?" }),
    ).toBeInTheDocument()
  })

  it("Propagovat promotes, says until when and closes", async () => {
    api.post.mockReturnValue(
      answer({
        recommendedUntil: "2026-12-02T10:00:00.000Z",
        source: "plan",
        promotions: balance(0),
      }),
    )
    const onChange = vi.fn()
    await renderDialog({ isInitiallyOpen: true, missingToMin: 1, onChange })

    await userEvent.click(await screen.findByRole("button", { name: "Propagovat" }))

    expect(api.post).toHaveBeenCalledWith("events/e1/promotion")
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Akce je propagovaná do 2. 12. v 11:00."),
    )
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it("none left on Free: Plus or one promotion, both to the payment and back here", async () => {
    promotionAnswer = () => answer(promotionState({ promotions: balance(0), plan: "free" }))
    await renderDialog({ isInitiallyOpen: true, missingToMin: 3 })

    const buy = await screen.findByRole("link", { name: /Koupit 1 propagaci · 99\sKč/ })
    expect(buy).toHaveAttribute("href", "/platba?produkt=propagace&akce=e1")
    expect(screen.getByRole("link", { name: /Pořídit Plus/ })).toHaveAttribute(
      "href",
      "/platba?produkt=plus&akce=e1&zalozka=propagace",
    )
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
      await screen.findByRole("dialog", { name: "Akce je propagovaná" }),
    ).toHaveAccessibleDescription(
      "Lidé se stejným zájmem v okolí ji vidí se štítkem „Propagováno“ do 2. 12. v 11:00.",
    )
    expect(screen.queryByRole("button", { name: "Propagovat" })).not.toBeInTheDocument()
  })
})
