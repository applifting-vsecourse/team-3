import { z } from "zod"

/**
 * The simulated card form (#354), mirroring the API's checks (DESIGN.md › Forms: client and
 * server). The documented test numbers are Stripe's (https://docs.stripe.com/testing).
 */
export const TEST_CARD = "4242 4242 4242 4242"
export const TEST_CARD_DECLINED = "4000 0000 0000 0002"

const digitsOf = (value: string): string => value.replace(/\D/g, "")

/** „4242424242424242“ as „4242 4242 4242 4242“ while typing; at most 19 digits. */
export const formatCardNumber = (value: string): string =>
  digitsOf(value)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, "$1 ")

/** „1234“ as „12/34“ while typing; a slash typed by hand stays. */
export const formatExpiry = (value: string): string => {
  const digits = digitsOf(value).slice(0, 4)
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits
}

export const isLuhnValid = (digits: string): boolean => {
  if (!/^\d{12,19}$/.test(digits)) return false
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i])
    if (i % 2 === 1) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
  }
  return sum % 10 === 0
}

/** Valid through the last day of its month. */
const isExpiryValid = (value: string, now: Date): boolean => {
  const match = /^(\d{2})\/(\d{2})$/.exec(value)
  if (!match) return false
  const month = Number(match[1])
  const year = 2000 + Number(match[2])
  if (month < 1 || month > 12) return false
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1)
}

export const cardSchema = (now: Date = new Date()) =>
  z.object({
    cardNumber: z
      .string()
      .min(1, "Zadej číslo karty")
      .refine((value) => isLuhnValid(digitsOf(value)), "Číslo karty není platné"),
    expiry: z
      .string()
      .min(1, "Zadej platnost karty")
      .regex(/^\d{2}\/\d{2}$/, "Platnost zadej jako MM/RR")
      .refine((value) => isExpiryValid(value, now), "Karta už neplatí"),
    cvc: z
      .string()
      .min(1, "Zadej CVC")
      .regex(/^\d{3,4}$/, "CVC má 3 nebo 4 číslice"),
  })
export type CardFormValues = z.input<ReturnType<typeof cardSchema>>
