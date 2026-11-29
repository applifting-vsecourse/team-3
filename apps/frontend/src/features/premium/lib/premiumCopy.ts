import type { Product, ToppingBalance } from "@/features/premium/api/premiumSchemas"

// The app's times are Prague's wherever the browser is (formatEvent.ts).
const PRAGUE_TZ = "Europe/Prague"

const dayFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
  year: "numeric",
})
// no weekday: after „do“ it would need the genitive („do středy“), and the short „po“ reads
// as the preposition („do po 30. 11.“, as in #529)
const dayTimeFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

/** „29. 12. 2026“ */
export const formatPlanDay = (date: Date): string => dayFormat.format(date)

/** „6. 12. v 18:00“: when a topping ends — to the hour, it can end at the event's start. */
export const formatToppingEnd = (date: Date): string => {
  const parts = dayTimeFormat.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value
  return `${get("day")}. ${get("month")}. v ${get("hour")}:${get("minute")}`
}

/** „99 Kč“ */
export const formatPrice = (crowns: number): string => `${crowns.toLocaleString("cs-CZ")}\u00a0Kč`

/**
 * Czech „z“ or „ze“ before a number, by how it is read: „ze 3“ (tří), „ze 4“, „ze 7“, „ze 17“,
 * „ze 30“…, but „z 2“, „z 5“, „z 20“.
 */
export const zOrZe = (count: number): string => {
  const reading = count >= 20 && count < 100 ? Math.floor(count / 10) : count
  return [3, 4, 7, 13, 14, 17].includes(reading) || count >= 100 ? "ze" : "z"
}

/**
 * The dialog's question (PO 29. 11.): „Použít 1 ze 3 topování?“; the last one by its name.
 * „Topování“ is the same word in every number.
 */
export const toppingQuestion = (total: number): string =>
  total === 1 ? "Použít tvoje poslední topování?" : `Použít 1 ${zOrZe(total)} ${total} topování?`

/** „Akce bude nahoře do 6. 12. v 18:00.“ */
export const toppingUntilSentence = (endsAt: Date): string =>
  `Akce bude nahoře do ${formatToppingEnd(endsAt)}.`

/** „Zbývá 1 topování“, „Zbývají 2 topování“, „Zbývá 5 topování“, „Žádné topování ti nezbývá“. */
export const toppingsLeftLabel = (total: number): string => {
  if (total === 0) return "Žádné topování ti nezbývá"
  return `${total >= 2 && total <= 4 ? "Zbývají" : "Zbývá"} ${total} topování`
}

/**
 * Where the toppings come from, after the count: „2 z Plus, 1 dokoupené“; the plan's refill
 * when there is one. Empty for none.
 */
export const toppingsDetail = (balance: ToppingBalance): string => {
  const parts = [
    balance.fromPlan > 0 ? `${balance.fromPlan} z tarifu Plus` : null,
    balance.purchased > 0
      ? `${balance.purchased} ${balance.purchased === 1 ? "dokoupené" : "dokoupená"}`
      : null,
  ].filter(Boolean)
  return parts.join(", ")
}

/** „Doplní se 1. 12. 2026 na 3.“ */
export const refillSentence = (refillsAt: Date, perMonth: number): string =>
  `Doplní se ${formatPlanDay(refillsAt)} na ${perMonth}.`

export const PRODUCT_NAMES: Record<Product, string> = {
  plus: "Tarif Plus na měsíc",
  topping: "1 topování akce",
}

/** The search value of /platba for each product, in Czech as the app's URLs are. */
export const PRODUCT_SEARCH = { plus: "plus", topping: "topovani" } as const
export const productFromSearch = (value: string): Product =>
  value === PRODUCT_SEARCH.topping ? "topping" : "plus"
