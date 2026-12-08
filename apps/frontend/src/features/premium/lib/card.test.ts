import { describe, expect, it } from "vitest"

import { cardSchema, formatCardNumber, formatExpiry, isLuhnValid } from "./card"

const now = new Date("2026-11-29T10:00:00Z")
const messagesOf = (values: { cardNumber: string; expiry: string; cvc: string }) => {
  const result = cardSchema(now).safeParse(values)
  return result.success ? {} : result.error.flatten().fieldErrors
}

describe("the simulated card form (#354)", () => {
  it("formats while typing", () => {
    expect(formatCardNumber("4242424242424242")).toBe("4242 4242 4242 4242")
    expect(formatCardNumber("4242-42")).toBe("4242 42")
    expect(formatExpiry("1234")).toBe("12/34")
    expect(formatExpiry("1")).toBe("1")
  })

  it("Luhn", () => {
    expect(isLuhnValid("4242424242424242")).toBe(true)
    expect(isLuhnValid("4242424242424241")).toBe(false)
  })

  it("takes the test cards (the API decides which one passes)", () => {
    expect(messagesOf({ cardNumber: "4242 4242 4242 4242", expiry: "12/34", cvc: "123" })).toEqual(
      {},
    )
    expect(messagesOf({ cardNumber: "4000 0000 0000 0002", expiry: "11/26", cvc: "1234" })).toEqual(
      {},
    )
  })

  it("says what is wrong, at the field", () => {
    // the form shows the first message of a field
    const empty = messagesOf({ cardNumber: "", expiry: "", cvc: "" })
    expect([empty.cardNumber?.[0], empty.expiry?.[0], empty.cvc?.[0]]).toEqual([
      "Zadej číslo karty",
      "Zadej platnost karty",
      "Zadej CVC",
    ])
    expect(messagesOf({ cardNumber: "4242 4242 4242 4241", expiry: "10/26", cvc: "12" })).toEqual({
      cardNumber: ["Číslo karty není platné"],
      expiry: ["Karta už neplatí"],
      cvc: ["CVC má 3 nebo 4 číslice"],
    })
  })
})
