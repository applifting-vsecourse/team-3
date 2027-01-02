import { inSentence } from "@/lib/inSentence"
import { PRAGUE_TZ } from "@/lib/time"
import { zOrZe } from "@/lib/zOrZe"

import type {
  Plans,
  PremiumStatus,
  Product,
  ToppingBalance,
} from "@/features/premium/api/premiumSchemas"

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
 * The dialog's question (PO 29. 11.): „Použít 1 ze 3 topování?“; the last one by its name or as free.
 * „Topování“ is the same word in every number.
 */
export const toppingQuestion = ({ total, starter }: ToppingBalance): string => {
  if (total > 1) return `Použít 1 ${zOrZe(total)} ${total} topování?`
  return starter === 1 ? "Použít topování zdarma?" : "Použít tvoje poslední topování?"
}

/** How long a topping lasts, after „Akce bude … mezi prvními“: „1 den“, „3 dny“, „5 dní“. */
export const toppingDaysLabel = (days: number): string =>
  `${days} ${days === 1 ? "den" : days >= 2 && days <= 4 ? "dny" : "dní"}`

/**
 * Where topped events appear first (since 9f9d6c97): only a list narrowed to a place — the
 * locality, its surroundings or a map area — and the home page with a locality. The same words
 * on /tarify, /platba and in the dialog.
 */
export const TOPPING_WHERE = "mezi prvními v seznamu akcí ve své lokalitě a na úvodní stránce"

/** „Akce bude 3 dny mezi prvními v seznamu akcí ve své lokalitě a na úvodní stránce“ */
export const toppingFirstSentence = (days: number): string =>
  `Akce bude ${toppingDaysLabel(days)} ${TOPPING_WHERE}`

/** Plus bought for a month or for a year (#354). */
export type PlusProduct = Extract<Product, "plus" | "plus_year">

export const isPlusProduct = (product: Product): product is PlusProduct =>
  product === "plus" || product === "plus_year"

/** „měsíc“ or „rok“: what one payment of Plus adds. */
const plusPeriodWord = (product: PlusProduct): string => (product === "plus_year" ? "rok" : "měsíc")

/** Beside every button that leads to paying: nobody should fear for their money. */
export const TEST_PAYMENT = "Testovací platba, peníze se nestrhnou."
/** The same once it is paid. */
export const TEST_PAYMENT_DONE = "Testovací platba, peníze se nestrhly."

/**
 * What one more paid month (or year) of Plus does: from the payment, or — paid early — after the
 * running period ends, never from the payment (`plusValidUntilAfterPayment` on the server).
 */
export const plusMonthSentence = (
  plusValidUntil: Date | null,
  product: PlusProduct = "plus",
): string =>
  plusValidUntil
    ? `Prodlouží Plus o ${plusPeriodWord(product)} po ${formatPlanDay(plusValidUntil)}, sám se neobnoví`
    : `Platí ${plusPeriodWord(product)} od zaplacení, sám se neobnoví`

/** „2 měsíce zdarma“: how many monthly payments a year of Plus saves; null when none. */
export const plusYearSavingLabel = (prices: Plans["prices"]): string | null => {
  if (prices.plus <= 0) return null
  const months = Math.floor((prices.plus * 12 - prices.plus_year) / prices.plus)
  if (months < 1) return null
  return `${months} ${months === 1 ? "měsíc" : months <= 4 ? "měsíce" : "měsíců"} zdarma`
}

/** „149 Kč měsíčně“, „1 490 Kč ročně“: Plus's price with its period. */
export const plusPriceLabel = (product: PlusProduct, prices: Plans["prices"]): string =>
  `${formatPrice(prices[product])} ${product === "plus_year" ? "ročně" : "měsíčně"}`

/** „Akce bude nahoře do 6. 12. v 18:00.“ */
export const toppingUntilSentence = (endsAt: Date): string =>
  `Akce bude nahoře do ${formatToppingEnd(endsAt)}.`

/** „Zbývá 1 topování“, „Zbývají 2 topování“, „Zbývá 5 topování“, „Žádné topování ti nezbývá“. */
export const toppingsLeftLabel = (total: number): string => {
  if (total === 0) return "Žádné topování ti nezbývá"
  return `${total >= 2 && total <= 4 ? "Zbývají" : "Zbývá"} ${total} topování`
}

/** „1 dokoupené“, „2 dokoupená“, „5 dokoupených“. */
const purchasedLabel = (count: number): string =>
  `${count} ${count === 1 ? "dokoupené" : count <= 4 ? "dokoupená" : "dokoupených"}`

/**
 * Where the toppings (or promotions) come from, after the count, in the order they go:
 * „2 z tarifu Plus, 3 zdarma, 1 dokoupené“. Empty for none.
 */
export const toppingsDetail = (balance: ToppingBalance): string => {
  const parts = [
    balance.fromPlan > 0 ? `${balance.fromPlan} z tarifu Plus` : null,
    balance.starter > 0 ? `${balance.starter} zdarma` : null,
    balance.purchased > 0 ? purchasedLabel(balance.purchased) : null,
  ].filter(Boolean)
  return parts.join(", ")
}

/** „Doplní se 1. 12. 2026 na 3.“ */
export const refillSentence = (refillsAt: Date, perMonth: number): string =>
  `Doplní se ${formatPlanDay(refillsAt)} na ${perMonth}.`

/**
 * The refill after what is left: „Topování z tarifu Plus se 1. 1. 2027 doplní na 3, ostatní ti
 * zůstanou.“ Beside free or bought ones „Doplní se na 3“ after „Zbývají 4“ reads as losing one.
 */
export const balanceRefillSentence = (
  word: "topování" | "promování",
  { starter, purchased, refillsAt }: ToppingBalance,
  perMonth: number,
): string => {
  if (!refillsAt) return ""
  if (starter + purchased === 0) return refillSentence(refillsAt, perMonth)
  const subject = word === "topování" ? "Topování" : "Promování"
  return `${subject} z tarifu Plus se ${formatPlanDay(refillsAt)} doplní na ${perMonth}, ostatní ti zůstanou.`
}

/**
 * When the toppings and promotions of a running Plus refill: its date, or — when Plus ends
 * sooner — that they come with extending it. Null on Free.
 */
export const plusRefillSentence = (
  { refillsIfExtendedAt, toppings }: PremiumStatus,
  plans: Pick<Plans, "plusToppingsPerMonth" | "plusPromotionsPerMonth">,
): string | null => {
  if (toppings.refillsAt) return `Tobě se doplní ${formatPlanDay(toppings.refillsAt)}.`
  return refillsIfExtendedAt ? refillIfExtendedSentence(refillsIfExtendedAt, plans) : null
}

/**
 * The same in the window where the plan's ones ran out: when `perMonth` of them come back, or —
 * when Plus ends sooner — that they come with extending it. Empty before the plans have loaded.
 */
export const usedUpRefillSentence = (
  refillsAt: Date | null,
  refillsIfExtendedAt: Date | null | undefined,
  perMonth: number,
  plans: Parameters<typeof refillIfExtendedSentence>[1] | undefined,
): string => {
  if (refillsAt) return ` ${refillSentence(refillsAt, perMonth)}`
  return refillsIfExtendedAt && plans
    ? ` ${refillIfExtendedSentence(refillsIfExtendedAt, plans)}`
    : ""
}

/** „z Plus“: free and bought ones stay beside them, so the numbers aren't the whole balance. */
export const refillIfExtendedSentence = (
  refillsAt: Date,
  plans: Pick<Plans, "plusToppingsPerMonth" | "plusPromotionsPerMonth">,
): string =>
  `Když Plus prodloužíš, ${formatPlanDay(refillsAt)} budeš mít z Plus zase ${plans.plusToppingsPerMonth} topování a ${promotionsCount(plans.plusPromotionsPerMonth)}.`

export const PRODUCT_NAMES: Record<Product, string> = {
  plus: "Tarif Plus na měsíc",
  plus_year: "Tarif Plus na rok",
  topping: "1 topování akce",
  promotion: "1 promování akce",
}

/** The search value of /platba for each product, in Czech as the app's URLs are. */
export const PRODUCT_SEARCH = {
  plus: "plus",
  plus_year: "plus-rocne",
  topping: "topovani",
  promotion: "propagace",
} as const satisfies Record<Product, string>
export const productFromSearch = (value: string): Product =>
  (Object.keys(PRODUCT_SEARCH) as Product[]).find((product) => PRODUCT_SEARCH[product] === value) ??
  "plus"

/**
 * Who a promoted event is shown to (#104, US-15 „zobrazení relevantním uživatelům“): the same
 * words in the dialog, on /tarify and /platba.
 */
export const promotionWhoSentence = (radiusKm: number): string =>
  `Ukážeme ji se štítkem „Promováno“ lidem, kteří mají její aktivitu v zájmech a bydlí do ${radiusKm} km, a jednou jim o ní dáme vědět`

/** „Akce bude promovaná do 6. 12. v 18:00.“ */
export const promotionUntilSentence = (endsAt: Date): string =>
  `Akce bude promovaná do ${formatToppingEnd(endsAt)}.`

/** The dialog's question: „Použít 1 ze 2 promování?“, the last one by its name or as free. */
export const promotionQuestion = ({ total, starter }: ToppingBalance): string => {
  if (total > 1) return `Použít 1 ${zOrZe(total)} ${total} promování?`
  return starter === 1 ? "Použít promování zdarma?" : "Použít tvoje poslední promování?"
}

/** „Zbývá 1 promování“, „Zbývají 2 promování“, „Zbývá 5 promování“, „Žádné promování ti nezbývá“. */
export const promotionsLeftLabel = (total: number): string => {
  if (total === 0) return "Žádné promování ti nezbývá"
  if (total === 1) return "Zbývá 1 promování"
  return total <= 4 ? `Zbývají ${total} promování` : `Zbývá ${total} promování`
}

/**
 * After paying, what the purchase gave: „Plus máš do 7. 1. 2027. Zbývají 3 topování. Zbývá 1 promování.“ The same
 * words on /platba and in the HobbyHub Plus dialog.
 */
export const paidSentence = (product: Product, premium: PremiumStatus): string =>
  isPlusProduct(product) && premium.plusValidUntil
    ? `Plus máš do ${formatPlanDay(premium.plusValidUntil)}. ${toppingsLeftLabel(premium.toppings.total)}. ${promotionsLeftLabel(premium.promotions.total)}.`
    : product === "promotion"
      ? `${promotionsLeftLabel(premium.promotions.total)}.`
      : `${toppingsLeftLabel(premium.toppings.total)}.`

/** „1 promování“, „2 promování“, „5 promování“: the word doesn't change with the count. */
const promotionsCount = (count: number): string => `${count} promování`

/** Where the HobbyHub Plus dialog was opened from (Figma T-04): its first sentence follows it. */
export type PlusDialogContext = "topping" | "promotion" | "membersOnly" | "partners"

/**
 * The dialog's first sentence by where it was opened (Figma T-04, Popis; [návrh] there): what
 * Plus gives for the thing just tried.
 */
export const plusIntroSentence = (context: PlusDialogContext, plans: Plans): string => {
  switch (context) {
    case "topping":
      return `S Plus máš ${plans.plusToppingsPerMonth} topování každý měsíc v ceně.`
    case "promotion":
      return `S Plus máš ${promotionsCount(plans.plusPromotionsPerMonth)} každý měsíc v ceně.`
    case "membersOnly":
      return "S Plus můžeš pořádat akce jen pro členy skupiny bez omezení."
    case "partners":
      return `S Plus přidáš až ${plans.friendRequestsPerDay.plus} lidí denně místo ${plans.friendRequestsPerDay.free}.`
  }
}

/** One line of Plus in the dialog's card; `id` says what it is about, so its icon follows it. */
export type PlusPoint = {
  id: "toppings" | "promotions" | "membersOnly" | "partners" | "extras"
  text: string
}

/** What Plus holds, as the dialog's card lists it (Figma T-04). */
export const plusDialogPoints = (plans: Plans): PlusPoint[] => [
  { id: "toppings", text: `${plans.plusToppingsPerMonth} topování každý měsíc v ceně` },
  {
    id: "promotions",
    text: `${promotionsCount(plans.plusPromotionsPerMonth)} každý měsíc v ceně`,
  },
  { id: "membersOnly", text: "Akce skupiny jen pro členy bez omezení" },
  {
    id: "partners",
    text: `Až ${plans.friendRequestsPerDay.plus} nových lidí denně v Najdi parťáka`,
  },
  {
    id: "extras",
    text: `Další topování za ${formatPrice(plans.prices.topping)}, promování za ${formatPrice(plans.prices.promotion)}`,
  },
]

/** „Akci chybí 2 lidé.“ — why promoting is the way for this event (US-15). */
export const missingSentence = (missing: number): string =>
  `Akci chybí ${missing} ${missing === 1 ? "člověk" : missing <= 4 ? "lidé" : "lidí"}.`

export const promotionOfferSentence = (radiusKm: number, activityName: string): string =>
  `Promování ji ukáže lidem do ${radiusKm} km, které baví ${inSentence(activityName)}. Sdílet odkaz je zdarma.`

/** A price would be misleading if the balance could not be loaded. */
export function promotionOfferLabel(
  price: number,
  balance: (Pick<ToppingBalance, "total" | "fromPlan"> & { starter?: number }) | undefined,
): string | null {
  if (!balance) return null
  if (balance.total === 0) return formatPrice(price)
  // The plan is spent first, then free promotions. Bought ones are never labelled free.
  const starter = balance.starter ?? 0
  const isFree = balance.fromPlan === 0 && starter > 0
  const count = isFree ? starter : balance.total
  const verb = count >= 2 && count <= 4 ? "Zbývají" : "Zbývá"
  return `${verb} ti ${count}${isFree ? " zdarma" : ""}`
}
