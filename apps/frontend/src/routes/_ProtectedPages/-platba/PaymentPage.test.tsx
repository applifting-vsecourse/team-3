import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory } from "@tanstack/react-router"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PaymentPage } from "./PaymentPage"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string }).code,
}))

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
const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
const refusal = (code: string, message: string) => ({
  json: () => Promise.reject(Object.assign(new Error(message), { code })),
})
const payment = (status: "pending" | "confirmed", product = "topping") => ({
  id: "p1",
  product,
  amount: product === "topping" ? 49 : product === "plus_year" ? 990 : 99,
  status,
  eventId: null,
  createdAt: "2026-11-29T10:00:00.000Z",
  confirmedAt: status === "confirmed" ? "2026-11-29T10:00:00.000Z" : null,
})
const paid = (product = "topping") =>
  answer({
    payment: payment("confirmed", product),
    premium: {
      plan: product === "plus" || product === "plus_year" ? "plus" : "free",
      plusValidUntil:
        product === "plus"
          ? "2026-12-29T10:00:00.000Z"
          : product === "plus_year"
            ? "2027-11-29T10:00:00.000Z"
            : null,
      toppings: {
        fromPlan: product.startsWith("plus") ? 3 : 0,
        starter: 0,
        purchased: product.startsWith("plus") ? 0 : 1,
        total: product.startsWith("plus") ? 3 : 1,
        refillsAt: null,
      },
      promotions: {
        fromPlan: product.startsWith("plus") ? 1 : 0,
        starter: 0,
        purchased: product === "promotion" ? 1 : 0,
        total: product.startsWith("plus") || product === "promotion" ? 1 : 0,
        refillsAt: null,
      },
      starterMembersOnlyLeft: 0,
    },
  })

const freeStatus = {
  plan: "free",
  plusValidUntil: null,
  toppings: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
  promotions: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
  starterMembersOnlyLeft: 0,
}

let confirm: () => unknown
let status: unknown
beforeEach(() => {
  confirm = () => paid()
  status = freeStatus
  api.get
    .mockReset()
    .mockImplementation((url: string) => answer(url === "premium/me" ? status : plans))
  api.post
    .mockReset()
    .mockImplementation((url: string, options: { json: { product: string } }) =>
      url === "payments" ? answer(payment("pending", options.json.product)) : confirm(),
    )
})

const renderPage = (
  props: {
    origin?: "profile"
    product?: "plus" | "plus_year" | "topping" | "promotion"
    onPlusProductChange?: (product: "plus" | "plus_year") => void
  } = {},
) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PaymentPage
        viewerId="org"
        origin={props.origin}
        product={props.product ?? "topping"}
        onPlusProductChange={props.onPlusProductChange}
      />
    </QueryClientProvider>,
  )

/** The simulation ends on „Zaplaceno“, with the payment the server is asked about. */
const expectLanded = async (router: {
  state: { location: { pathname: string; search: unknown } }
}) => {
  await waitFor(() => expect(router.state.location.pathname).toBe("/zaplaceno"))
  expect(router.state.location.search).toEqual({ platba: "p1", odkud: "plans" })
  // /platba itself celebrates nothing any more
  expect(screen.queryByRole("heading", { name: "Zaplaceno" })).not.toBeInTheDocument()
}

const fillCard = async (cardNumber = "4242424242424242", expiry = "1234", cvc = "123") => {
  await userEvent.type(await screen.findByLabelText("Číslo karty *"), cardNumber)
  await userEvent.type(screen.getByLabelText("Platnost *"), expiry)
  await userEvent.type(screen.getByLabelText("CVC *"), cvc)
}

describe("PaymentPage: the simulated payment (#354)", () => {
  it("a changed price stops before confirmation and a retry keeps the same payment", async () => {
    const changed = { ...payment("pending", "plus"), amount: 149 }
    api.post.mockReturnValueOnce(answer(changed))
    confirm = () => refusal("CARD_DECLINED", "Banka platbu zamítla. Zkus jinou kartu.")
    const { router } = await renderPage({ product: "plus", onPlusProductChange: vi.fn() })
    await fillCard("4000000000000002")
    await userEvent.click(screen.getByRole("button", { name: /^Zaplatit 99/ }))

    expect(await screen.findByText(/Cena se změnila na 149 Kč/)).toBeVisible()
    expect(screen.getByText("149 Kč")).toBeVisible()
    expect(screen.queryByText(/Ročně máš/)).not.toBeInTheDocument()
    expect(api.post.mock.calls.map(([url]) => url as string)).toEqual(["payments"])
    const submit = screen.getByRole("button", { name: /^Zaplatit 149/ })
    await userEvent.click(submit)
    expect(await screen.findByText("Banka platbu zamítla. Zkus jinou kartu.")).toBeVisible()

    const number = screen.getByLabelText("Číslo karty *")
    await userEvent.clear(number)
    await userEvent.type(number, "4242424242424242")
    confirm = () =>
      answer({
        payment: { ...payment("confirmed", "plus"), amount: 149 },
        premium: { ...freeStatus, plan: "plus" },
      })
    await userEvent.click(submit)
    await expectLanded(router)
    expect(api.post.mock.calls.map(([url]) => url as string)).toEqual([
      "payments",
      "payments/p1/confirm",
      "payments/p1/confirm",
    ])
  })

  it("a simulated renewal keeps the way back to the profile", async () => {
    confirm = () => paid("plus")
    const { router } = await renderPage({ product: "plus", origin: "profile" })
    await fillCard()
    await userEvent.click(screen.getByRole("button", { name: /^Zaplatit 99/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/zaplaceno"))
    expect(router.state.location.search).toEqual({ platba: "p1", odkud: "profile" })
  })

  it("says clearly that nothing is paid, with the test cards; the card fields keep no autocomplete", async () => {
    await renderPage()

    expect(await screen.findByText("Testovací platba, peníze se nestrhnou.")).toBeInTheDocument()
    expect(screen.getByText(/Karta 4000 0000 0000 0002 ukáže zamítnutou platbu/)).toBeVisible()
    for (const label of ["Číslo karty *", "Platnost *", "CVC *"]) {
      expect(screen.getByLabelText(label)).toHaveAttribute("autocomplete", "off")
      expect(screen.getByLabelText(label)).toHaveAttribute("inputmode", "numeric")
    }
    expect(screen.getByRole("button", { name: "Zaplatit 49 Kč" })).toBeInTheDocument()
  })

  it("formats the number and the expiry while typing", async () => {
    await renderPage()
    await fillCard()

    expect(screen.getByLabelText("Číslo karty *")).toHaveValue("4242 4242 4242 4242")
    expect(screen.getByLabelText("Platnost *")).toHaveValue("12/34")
  })

  it("checks the card before sending it", async () => {
    await renderPage()
    await fillCard("4242424242424241", "1026", "12")
    await userEvent.click(screen.getByRole("button", { name: /^Zaplatit/ }))

    expect(await screen.findByText("Číslo karty není platné")).toBeVisible()
    expect(screen.getByText("Karta už neplatí")).toBeVisible()
    expect(screen.getByText("CVC má 3 nebo 4 číslice")).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
  })

  it("pays for one topping from /tarify: no event, and on to „Zaplaceno“ with that payment", async () => {
    const { router } = await renderPage()
    await fillCard()
    await userEvent.click(screen.getByRole("button", { name: /^Zaplatit 49/ }))

    await expectLanded(router)
    // an event's dialog pays inside itself (PO 7. 12.): /platba belongs to no event
    expect(api.post).toHaveBeenCalledWith("payments", { json: { product: "topping" } })
    expect(api.post).toHaveBeenCalledWith("payments/p1/confirm", {
      json: { cardNumber: "4242 4242 4242 4242", expiry: "12/34", cvc: "123" },
    })
  })

  it("pays for one promotion (#104)", async () => {
    confirm = () => paid("promotion")
    const { router } = await renderPage({ product: "promotion" })
    expect(await screen.findByRole("heading", { name: "1 promování akce" })).toBeVisible()
    await fillCard()
    await userEvent.click(screen.getByRole("button", { name: /^Zaplatit 99/ }))

    await expectLanded(router)
    expect(api.post).toHaveBeenCalledWith("payments", { json: { product: "promotion" } })
  })

  it("Plus: paid with the card, then „Zaplaceno“ says until when", async () => {
    confirm = () => paid("plus")
    const { router } = await renderPage({ product: "plus" })
    await fillCard()
    await userEvent.click(screen.getByRole("button", { name: "Zaplatit 99 Kč" }))

    await expectLanded(router)
    expect(api.post).toHaveBeenCalledWith("payments", { json: { product: "plus" } })
  })

  it("a year of Plus: 990 Kč a year, 12 months from paying (#354)", async () => {
    confirm = () => paid("plus_year")
    api.post.mockImplementation((url: string) =>
      url === "payments" ? answer(payment("pending", "plus_year")) : confirm(),
    )
    const { router } = await renderPage({ product: "plus_year" })

    expect(await screen.findByRole("heading", { name: "Tarif Plus na rok" })).toBeVisible()
    expect(screen.getByText("Platí rok od zaplacení, sám se neobnoví")).toBeVisible()
    await fillCard()
    await userEvent.click(screen.getByRole("button", { name: "Zaplatit 990\u00a0Kč" }))

    await expectLanded(router)
    expect(api.post).toHaveBeenCalledWith("payments", { json: { product: "plus_year" } })
  })

  it("Měsíčně / Ročně on the payment page asks for the other Plus (#354)", async () => {
    const onPlusProductChange = vi.fn()
    await renderPage({ product: "plus", onPlusProductChange })

    expect(await screen.findByRole("radio", { name: "Měsíčně" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
    await userEvent.click(screen.getByRole("radio", { name: "Ročně · 990\u00a0Kč" }))
    expect(onPlusProductChange).toHaveBeenCalledWith("plus_year")
  })

  it("while paying, Měsíčně / Ročně can't be switched: the payment is for the period picked (review)", async () => {
    confirm = () => ({ json: () => new Promise(() => undefined) })
    await renderPage({ product: "plus", onPlusProductChange: vi.fn() })
    await fillCard()
    await userEvent.click(screen.getByRole("button", { name: "Zaplatit 99\u00a0Kč" }))

    await waitFor(() =>
      expect(screen.getByRole("radio", { name: "Ročně · 990\u00a0Kč" })).toBeDisabled(),
    )
    expect(screen.getByRole("radio", { name: "Měsíčně" })).toBeDisabled()
  })

  it("a declined month, then Ročně: a new payment for the year is confirmed, not the month's (review)", async () => {
    let created = 0
    api.post.mockImplementation((url: string, options: { json: { product: string } }) =>
      url === "payments"
        ? answer({ ...payment("pending", options.json.product), id: `p${++created}` })
        : confirm(),
    )
    confirm = () => refusal("CARD_DECLINED", "Banka platbu zamítla. Zkus jinou kartu.")
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    // the route keeps the page (one key) when Měsíčně / Ročně changes the product
    const page = (product: "plus" | "plus_year") => (
      <QueryClientProvider client={client}>
        <PaymentPage
          viewerId="org"
          product={product}
          onPlusProductChange={vi.fn()}
        />
      </QueryClientProvider>
    )
    const view = await renderWithRouter(page("plus"))
    await fillCard("4000000000000002")
    await userEvent.click(screen.getByRole("button", { name: "Zaplatit 99\u00a0Kč" }))
    expect(await screen.findByText("Banka platbu zamítla. Zkus jinou kartu.")).toBeVisible()

    view.rerender(page("plus_year"))
    confirm = () => paid("plus_year")
    const number = screen.getByLabelText("Číslo karty *")
    await userEvent.clear(number)
    await userEvent.type(number, "4242424242424242")
    await userEvent.click(screen.getByRole("button", { name: "Zaplatit 990\u00a0Kč" }))

    // the month's p1 is left pending; the year's own p2 is the one confirmed (the mocked
    // answer to a confirmation always carries p1, which is what the address then names)
    await expectLanded(view.router)
    expect(api.post.mock.calls.map(([url]) => url as string)).toEqual([
      "payments",
      "payments/p1/confirm",
      "payments",
      "payments/p2/confirm",
    ])
    expect(api.post).toHaveBeenCalledWith("payments", { json: { product: "plus_year" } })
  })

  it("a topping offers no Měsíčně / Ročně", async () => {
    await renderPage({ onPlusProductChange: vi.fn() })
    await screen.findByRole("heading", { name: "1 topování akce" })
    expect(screen.queryByRole("radio", { name: /^Ročně/ })).not.toBeInTheDocument()
  })

  it("Plus for a month from paying, or paid early a month after the running one (review #567)", async () => {
    await renderPage({ product: "plus" })
    expect(await screen.findByText("Platí měsíc od zaplacení, sám se neobnoví")).toBeVisible()
  })

  it("Plus still running: the month is added after it ends", async () => {
    status = {
      ...freeStatus,
      plan: "plus",
      plusValidUntil: "2026-12-29T10:00:00.000Z",
    }
    await renderPage({ product: "plus" })
    expect(
      await screen.findByText("Prodlouží Plus o měsíc po 29. 12. 2026, sám se neobnoví"),
    ).toBeVisible()
  })

  it("a topping lasts as long as the API says, in Czech", async () => {
    await renderPage()
    expect(
      await screen.findByText(
        "Akce bude 3 dny mezi prvními v seznamu akcí ve své lokalitě a na úvodní stránce, nejdéle do začátku",
      ),
    ).toBeVisible()
  })

  it("a declined card: the reason above the form, and another card pays the same payment", async () => {
    confirm = () => refusal("CARD_DECLINED", "Banka platbu zamítla. Zkus jinou kartu.")
    const { router } = await renderPage()
    await fillCard("4000000000000002")
    await userEvent.click(screen.getByRole("button", { name: /^Zaplatit/ }))

    const alert = await screen.findByText("Banka platbu zamítla. Zkus jinou kartu.")
    expect(within(alert.closest("[role=alert]")!).getByText("Platba neprošla")).toBeVisible()

    confirm = () => paid()
    const number = screen.getByLabelText("Číslo karty *")
    await userEvent.clear(number)
    await userEvent.type(number, "4242424242424242")
    await userEvent.click(screen.getByRole("button", { name: /^Zaplatit/ }))

    await expectLanded(router)
    // one payment: the second try confirms the first
    expect(api.post.mock.calls.filter(([url]) => url === "payments")).toHaveLength(1)
  })

  it("a real card number: the API's word at the field", async () => {
    confirm = () =>
      refusal("TEST_CARD_ONLY", "Testovací platba: projde jen karta 4242 4242 4242 4242.")
    await renderPage()
    await fillCard("5555555555554444")
    await userEvent.click(screen.getByRole("button", { name: /^Zaplatit/ }))

    await waitFor(() =>
      expect(screen.getByLabelText("Číslo karty *")).toHaveAttribute("aria-invalid", "true"),
    )
    expect(
      screen.getByText("Testovací platba: projde jen karta 4242 4242 4242 4242."),
    ).toBeVisible()
  })

  it("the plans failing to load: the error and a way to try again", async () => {
    let isOffline = true
    api.get.mockImplementation((url: string) => {
      if (url !== "plans") return answer(status)
      if (!isOffline) return answer(plans)
      isOffline = false
      return { json: () => Promise.reject(new Error("Bez spojení.")) }
    })
    await renderPage()

    expect(await screen.findByText("Platbu se nepodařilo načíst")).toBeVisible()
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(await screen.findByLabelText("Číslo karty *")).toBeVisible()
  })
})

describe("PaymentPage: at Stripe (#815)", () => {
  const url = "https://checkout.stripe.com/c/pay/cs_test_1"
  const assign = vi.fn()
  beforeEach(() => {
    assign.mockReset()
    vi.stubGlobal("location", { ...window.location, assign })
    api.get.mockImplementation((path: string) =>
      answer(
        path === "payments/gateway"
          ? { gateway: "stripe" }
          : path === "premium/me"
            ? freeStatus
            : plans,
      ),
    )
    api.post.mockImplementation(() =>
      answer({ payment: payment("pending", "plus"), checkoutUrl: url }),
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  const visit = (
    history = createMemoryHistory({ initialEntries: ["/platba"] }),
    viewerId = "org",
  ) =>
    renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <PaymentPage
          viewerId={viewerId}
          product="plus"
        />
      </QueryClientProvider>,
      { history },
    )

  it("opened directly: the payment starts by itself and the history remembers it", async () => {
    const history = createMemoryHistory({ initialEntries: ["/platba"] })
    await visit(history)
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith(url))
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(history.location.state.openCheckout).toEqual({
      paymentId: "p1",
      url,
      viewerId: "org",
      product: "plus",
    })
    // remembering it changes nothing on the page being left
    expect(screen.getByText("Přesměrovávám na platbu…")).toBeVisible()
  })

  it("Back from Stripe with the page loaded again makes no other payment and no loop", async () => {
    const history = createMemoryHistory({ initialEntries: ["/platba"] })
    const left = await visit(history)
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    left.unmount()

    await visit(history)
    expect(await screen.findByRole("button", { name: "Pokračovat v platbě" })).toBeVisible()
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it("a new purchase after coming back is a new payment", async () => {
    const history = createMemoryHistory({ initialEntries: ["/tarify", "/platba"] })
    const left = await visit(history)
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    left.unmount()

    history.back()
    history.push("/platba")
    await visit(history)
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2))
    expect(api.post).toHaveBeenCalledTimes(2)
  })

  it("someone else signed in meanwhile is never offered that payment", async () => {
    const history = createMemoryHistory({ initialEntries: ["/platba"] })
    const left = await visit(history)
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    left.unmount()

    await visit(history, "someone-else")
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole("button", { name: "Pokračovat v platbě" })).toBeNull()
  })
})
