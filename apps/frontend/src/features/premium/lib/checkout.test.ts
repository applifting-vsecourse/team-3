import { describe, expect, it } from "vitest"

import type { PremiumStatus } from "@/features/premium/api/premiumSchemas"

import {
  isPaidHeld,
  isStripeCheckoutUrl,
  originOf,
  paidLine,
  paidSteps,
  paidTitle,
} from "./checkout"

const balance = (total: number) => ({
  starter: 0,
  fromPlan: 0,
  purchased: total,
  total,
  refillsAt: null,
})
const premium = (overrides: Partial<PremiumStatus> = {}): PremiumStatus => ({
  plan: "free",
  starterMembersOnlyLeft: 0,
  plusValidUntil: null,
  toppings: balance(0),
  promotions: balance(0),
  ...overrides,
})

describe("isStripeCheckoutUrl", () => {
  it("only Stripe's hosted page over https", () => {
    expect(isStripeCheckoutUrl("https://checkout.stripe.com/c/pay/cs_test_1")).toBe(true)
    expect(isStripeCheckoutUrl("https://checkout.stripe.com.evil.example/pay")).toBe(false)
    expect(isStripeCheckoutUrl("http://checkout.stripe.com/c/pay/cs_test_1")).toBe(false)
    expect(isStripeCheckoutUrl("javascript:alert(1)")).toBe(false)
    expect(isStripeCheckoutUrl("/zaplaceno")).toBe(false)
    expect(isStripeCheckoutUrl(null)).toBe(false)
  })
})

describe("originOf", () => {
  it("an event's dialog, Najdi parťáka, else the plans", () => {
    expect(originOf("promotion", "e1")).toBe("promotion")
    expect(originOf("topping", "e1")).toBe("topping")
    expect(originOf("membersOnly", "e1")).toBe("event")
    // the dialog's tab means nothing without its event
    expect(originOf("topping", undefined)).toBe("plans")
    expect(originOf("partners", undefined)).toBe("partners")
    expect(originOf("membersOnly", undefined)).toBe("plans")
    expect(originOf(undefined, undefined)).toBe("plans")
  })
})

describe("paidSteps", () => {
  const plusMain = {
    label: "Podívat se, co s Plus umíš",
    target: { kind: "page", to: "/profil" },
  }

  it.each([
    ["plans", { kind: "page", to: "/tarify" }],
    ["partners", { kind: "page", to: "/partaci" }],
    ["profile", { kind: "page", to: "/profil" }],
    [undefined, { kind: "page", to: "/akce" }],
  ] as const)("Plus from %s: what Plus gives first, the way back under it", (origin, target) => {
    for (const product of ["plus", "plus_year"] as const) {
      expect(paidSteps({ origin, product, eventId: null })).toEqual({
        primary: plusMain,
        note: null,
        back: { label: "Vrátit se zpátky", target },
      })
    }
  })

  it.each([
    ["event", "event"],
    ["topping", "top"],
    ["promotion", "promote"],
    [undefined, "event"],
  ] as const)(
    "Plus bought at an event (%s) leads back to it, on the tab it left",
    (origin, kind) => {
      expect(paidSteps({ origin, product: "plus", eventId: "e1" })).toEqual({
        primary: plusMain,
        note: null,
        back: { label: "Vrátit se zpátky", target: { kind, eventId: "e1" } },
      })
    },
  )

  it("an address saying „event“ without the payment's event leads back to Akce", () => {
    expect(paidSteps({ origin: "event", product: "plus", eventId: null }).back?.target).toEqual({
      kind: "page",
      to: "/akce",
    })
  })

  it("a promotion bought at an event: not promoted yet, confirm it", () => {
    expect(
      paidSteps({ origin: "event", product: "promotion", eventId: "e1", refusal: null }),
    ).toEqual({
      primary: { label: "Promovat akci", target: { kind: "promote", eventId: "e1" } },
      note: "Akce ještě promovaná není, stačí to potvrdit.",
      back: { label: "Zpět na akci", target: { kind: "event", eventId: "e1" } },
    })
  })

  it("a topping bought at an event: not topped yet, confirm it", () => {
    expect(
      paidSteps({ origin: "event", product: "topping", eventId: "e1", refusal: null }),
    ).toEqual({
      primary: { label: "Topovat akci", target: { kind: "top", eventId: "e1" } },
      note: "Akce ještě topovaná není, stačí to potvrdit.",
      back: { label: "Zpět na akci", target: { kind: "event", eventId: "e1" } },
    })
  })

  it("what was bought wins over the tab: a topping tops, a promotion promotes", () => {
    const kindOf = (origin: "topping" | "promotion", product: "topping" | "promotion") =>
      paidSteps({ origin, product, eventId: "e1" }).primary.target.kind
    expect(kindOf("promotion", "topping")).toBe("top")
    expect(kindOf("topping", "promotion")).toBe("promote")
  })

  it("the origin lost on the way: the payment's own event still leads on", () => {
    expect(
      paidSteps({ origin: undefined, product: "topping", eventId: "e1" }).primary.target.kind,
    ).toBe("top")
  })

  it("a one-off purchase outside an event leads to the list of my events", () => {
    expect(paidSteps({ origin: "plans", product: "topping", eventId: null })).toEqual({
      primary: { label: "Moje akce", target: { kind: "page", to: "/moje/akce" } },
      note: null,
      back: null,
    })
  })
})

describe("paidTitle and paidLine", () => {
  it("Plus: that I have it and until when", () => {
    const plus = premium({ plan: "plus", plusValidUntil: new Date("2027-01-31T10:00:00.000Z") })

    expect(paidTitle("plus", plus)).toBe("Máš HobbyHub Plus")
    expect(paidTitle("plus_year", plus)).toBe("Máš HobbyHub Plus")
    expect(paidLine("plus", 99, plus)).toMatch(/^Platí do 31\. 1\./)
  })

  it("one promotion or topping: how many I have and what was paid, from the payment", () => {
    expect(paidTitle("promotion", premium({ promotions: balance(1) }))).toBe("Máš 1 promování")
    expect(paidTitle("topping", premium({ toppings: balance(2) }))).toBe("Máš 2 topování")
    expect(paidLine("promotion", 99, premium())).toMatch(/^Zaplaceno, 99\sKč\.$/)
  })
})

describe("the confirmation opened again later", () => {
  const plus = premium({ plan: "plus", plusValidUntil: new Date("2027-01-31T10:00:00.000Z") })

  it("holds while Plus runs or one of that kind is left", () => {
    expect(isPaidHeld("plus", plus)).toBe(true)
    expect(isPaidHeld("plus_year", premium())).toBe(false)
    expect(isPaidHeld("promotion", premium({ promotions: balance(1) }))).toBe(true)
    expect(isPaidHeld("promotion", premium({ toppings: balance(2) }))).toBe(false)
    expect(isPaidHeld("topping", premium())).toBe(false)
  })

  it("Plus that no longer runs: what was paid, no claim of having it", () => {
    expect(paidTitle("plus", premium())).toBe("Platba za HobbyHub Plus proběhla")
    expect(paidLine("plus", 99, premium())).toMatch(/^Zaplaceno, 99\sKč\. Teď už Plus neplatí\.$/)
  })

  it("none of that kind left: what was paid, and no word on where it went", () => {
    expect(paidTitle("promotion", premium())).toBe("Platba za promování proběhla")
    expect(paidTitle("topping", premium())).toBe("Platba za topování proběhla")
    for (const title of [paidTitle("promotion", premium()), paidTitle("topping", premium())]) {
      expect(title).not.toMatch(/Máš|0|využi|spotřeb|použi/i)
    }
    expect(paidLine("promotion", 99, premium())).toMatch(/^Zaplaceno, 99\sKč\.$/)
  })

  it.each([
    ["topping", "topping", "e1", { kind: "event", eventId: "e1" }],
    ["promotion", "promotion", "e1", { kind: "event", eventId: "e1" }],
    ["plus", "plans", null, { kind: "page", to: "/tarify" }],
    ["plus", "partners", null, { kind: "page", to: "/partaci" }],
  ] as const)(
    "%s from %s: only the way back, nothing more to buy or confirm",
    (product, origin, eventId, target) => {
      expect(paidSteps({ origin, product, eventId, isHeld: false })).toEqual({
        primary: { label: "Vrátit se zpátky", target },
        note: null,
        back: null,
      })
    },
  )
})
