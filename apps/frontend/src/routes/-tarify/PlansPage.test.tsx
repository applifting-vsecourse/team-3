import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PlansPage } from "./PlansPage"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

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
const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
const freeStatus = {
  plan: "free",
  plusValidUntil: null,
  toppings: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
  promotions: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
  starterMembersOnlyLeft: 0,
}

let status: unknown
beforeEach(() => {
  status = freeStatus
  api.get
    .mockReset()
    .mockImplementation((url: string) => answer(url === "premium/me" ? status : plans))
})

const renderPage = (viewerId: string | null = null) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PlansPage viewerId={viewerId} />
    </QueryClientProvider>,
  )

describe("PlansPage (#354)", () => {
  it("the title names the product, the pitch goes under it (PO 7. 12., Figma T-01)", async () => {
    await renderPage()

    expect(screen.getByRole("heading", { level: 1, name: "HobbyHub Plus" })).toBeInTheDocument()
    expect(screen.getByText("Doplň lidi dřív, než musíš akci zrušit.")).toBeVisible()
  })

  it("Free and Plus side by side, row by feature, with the API's numbers", async () => {
    await renderPage()

    const table = await screen.findByRole("table", { name: "Co obsahují tarify Free a Plus" })
    const topping = within(table).getByRole("row", {
      name: /Topování akce \(mezi prvními ve své lokalitě až 3 dny, nejdéle do začátku akce\)/,
    })
    expect(within(topping).getByText("Na začátek 3 zdarma, další za 49 Kč")).toBeVisible()
    expect(within(topping).getByText("3 každý měsíc v ceně, další za 49 Kč")).toBeVisible()
    expect(
      within(table).getByRole("row", {
        name: /Promování akce .*až 3 dny, nejdéle do začátku akce/,
      }),
    ).toBeVisible()
    const membersOnly = within(table).getByRole("row", { name: /Akce skupiny jen pro členy/ })
    expect(within(membersOnly).getByText("Na začátek 3 zdarma, další s Plus")).toBeVisible()
    expect(within(membersOnly).getByText("Bez omezení")).toBeVisible()
    const partners = within(table).getByRole("row", { name: /Najdi parťáka/ })
    expect(within(partners).getByText("20")).toBeVisible()
    expect(within(partners).getByText("50")).toBeVisible()
  })

  it("both products go to the payment; a visitor's status is never asked for", async () => {
    await renderPage()

    expect(
      await screen.findByRole("link", { name: "Pořídit Plus za 149\u00a0Kč" }),
    ).toHaveAttribute("href", "/platba?produkt=plus")
    expect(screen.getByText(/Testovací platba, peníze se nestrhnou\./)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Koupit 1 topování za 49\u00a0Kč" })).toHaveAttribute(
      "href",
      "/platba?produkt=topovani",
    )
    expect(api.get).not.toHaveBeenCalledWith("premium/me")
  })

  it("beside the table the questions a plan raises, with the API's numbers (review #567)", async () => {
    await renderPage()

    const questions = await screen.findByRole("region", { name: "Časté otázky" })
    expect(within(questions).getByText("Co topování udělá?")).toBeVisible()
    expect(within(questions).getByText("Co dostanu zdarma na začátek?")).toBeVisible()
    expect(
      within(questions).getByText(
        /^Každý účet jednou: 3 topování, 1 promování a 3 akce skupiny jen pro členy\./,
      ),
    ).toBeVisible()
    expect(
      within(questions).getByText(
        /Promování se ti vrátí, pokud o něm ještě nikdo nedostal upozornění/,
      ),
    ).toBeVisible()
    expect(within(questions).getByText(/^Akce bude 3 dny mezi prvními/)).toBeVisible()
    expect(
      within(questions).getByText(
        /^Vždycky po měsíci ode dne, kdy ti Plus začalo.*na 3, promování na 1\. Nevyužitá/,
      ),
    ).toBeVisible()
    expect(
      within(questions).getByText(/^Topování, které ještě běží, se ti vrátí\. Promování.*jen když/),
    ).toBeVisible()
    expect(within(questions).getByText("Co se stane, až Plus skončí?")).toBeVisible()
    expect(
      within(questions).getByText(/Dokoupená a ta zdarma na začátek ti zůstanou, nevyužitá z Plus/),
    ).toBeVisible()
    expect(
      within(questions).getByText(/nové období se přidá až za konec toho, které ti běží/),
    ).toBeVisible()
  })

  it("monthly or yearly Plus: the year's price, its saving and its own payment (#354)", async () => {
    await renderPage()

    const price = await screen.findByRole("row", { name: /Cena/ })
    expect(within(price).getByText("149 Kč měsíčně nebo 1 490 Kč ročně")).toBeVisible()
    expect(screen.getByRole("radio", { name: "Měsíčně" })).toHaveAttribute("aria-checked", "true")
    expect(screen.getByText("Ročně máš 2 měsíce zdarma.")).toBeVisible()

    await userEvent.click(screen.getByRole("radio", { name: "Ročně · 1\u00a0490\u00a0Kč" }))
    expect(
      screen.getByRole("link", { name: "Pořídit Plus na rok za 1\u00a0490\u00a0Kč" }),
    ).toHaveAttribute("href", "/platba?produkt=plus-rocne")
  })

  it("with Plus running: until when, and a month more", async () => {
    status = { ...freeStatus, plan: "plus", plusValidUntil: "2026-12-29T10:00:00.000Z" }
    await renderPage("org")

    expect(await screen.findByText("Plus máš do 29. 12. 2026.")).toBeVisible()
    expect(screen.getByRole("link", { name: "Prodloužit Plus o měsíc" })).toHaveAttribute(
      "href",
      "/platba?produkt=plus",
    )
  })

  it("with Plus the question about refills has the viewer's own date", async () => {
    const plus = { ...freeStatus, plan: "plus", plusValidUntil: "2027-10-22T10:00:00.000Z" }
    status = {
      ...plus,
      toppings: { ...freeStatus.toppings, refillsAt: "2026-11-22T11:00:00.000Z" },
    }
    await renderPage("org")

    expect(await screen.findByText(/Tobě se doplní 22\. 11\. 2026\./)).toBeVisible()
  })

  it("the plans failing to load: the error and a way to try again", async () => {
    let isOffline = true
    api.get.mockImplementation(() => {
      if (!isOffline) return answer(plans)
      isOffline = false
      return { json: () => Promise.reject(new Error("Bez spojení.")) }
    })
    await renderPage()

    expect(await screen.findByText("Tarify se nepodařilo načíst")).toBeVisible()
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(await screen.findByRole("table")).toBeVisible()
  })
})
