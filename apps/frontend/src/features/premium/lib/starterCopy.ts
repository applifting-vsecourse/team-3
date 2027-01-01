import type {
  CreditSource,
  Plan,
  Plans,
  ToppingBalance,
} from "@/features/premium/api/premiumSchemas"

import { formatPrice, toppingsDetail, toppingsLeftLabel } from "./premiumCopy"

/** What the dialog spends; both words are the same in every number. */
export type CreditKind = "topping" | "promotion"
const CREDIT_WORDS: Record<CreditKind, string> = { topping: "topování", promotion: "promování" }

/** Only with a credit left: confirm the same source the dialog names, in the server's order. */
export const nextCreditSource = (balance: ToppingBalance): CreditSource => {
  if (balance.fromPlan > 0) return "plan"
  return balance.starter > 0 ? "starter" : "purchased"
}

const nextSourceLabel = (balance: ToppingBalance, word: string): string => {
  const source = nextCreditSource(balance)
  if (source === "plan") return `${word} z tarifu Plus`
  return source === "starter" ? `${word} zdarma` : `dokoupené ${word}`
}

/** „Zbývá ti 1“, „Zbývají ti 3“, „Zbývá ti 5“ */
const leftOf = (count: number): string =>
  `${count >= 2 && count <= 4 ? "Zbývají ti" : "Zbývá ti"} ${count}`

/**
 * The confirmation's note: which one will be used when there are more kinds, or how many free
 * ones are left and what comes after them. Null when there is nothing to choose or explain: only
 * the plan's or only bought ones. `plans` missing (loading, failed): without the price.
 */
export const creditNote = (
  kind: CreditKind,
  balance: ToppingBalance,
  plan: Plan,
  plans: Plans | undefined,
  hasSourceChanged = false,
): string | null => {
  const word = CREDIT_WORDS[kind]
  const { fromPlan, starter, purchased } = balance
  // Even a single bought credit needs naming when the previous confirmation said „zdarma“.
  if (hasSourceChanged || [fromPlan, starter, purchased].filter((count) => count > 0).length > 1) {
    return `Použije se ${nextSourceLabel(balance, word)}. Máš ${toppingsDetail(balance)}.`
  }
  if (starter === 0) return null
  if (!plans) return `Máš ${starter} ${word} zdarma.`
  const atStart = kind === "topping" ? plans.starterToppings : plans.starterPromotions
  const left =
    starter === atStart
      ? `Na začátek máš ${starter} ${word} zdarma.`
      : `${leftOf(starter)} ${word} zdarma.`
  const buy = `${starter > 1 ? "Až dojdou, další dokoupíš po" : "Další dokoupíš za"} ${formatPrice(plans.prices[kind])}`
  return `${left} ${buy}${plan === "plus" ? "" : ", nebo si pořídíš Plus"}.`
}

/** In an offer of topping, in place of the price: „Máš 3 topování zdarma.“, „Zbývají 2 topování.“ */
export const toppingsAvailableSentence = (balance: ToppingBalance): string =>
  nextCreditSource(balance) === "starter"
    ? `Máš ${balance.starter} topování zdarma.`
    : `${toppingsLeftLabel(balance.total)}.`

/** The button after publishing: a price only for who has no topping. */
export const topButtonLabel = (balance: ToppingBalance, price: number): string => {
  if (balance.total === 0) return `Topovat za ${formatPrice(price)}`
  return nextCreditSource(balance) === "starter" ? "Topovat zdarma" : "Topovat akci"
}

/** „1 akce skupiny jen pro členy“, „3 akce…“, „5 akcí…“: what an account gets at the start. */
export const membersOnlyEventsCount = (count: number): string =>
  `${count} ${count >= 1 && count <= 4 ? "akce" : "akcí"} skupiny jen pro členy`

/** „3 akce jen pro členy zdarma“, „5 akcí jen pro členy zdarma“ */
const freeMembersOnlyEvents = (count: number): string =>
  `${count} ${count >= 2 && count <= 4 ? "akce" : "akcí"} jen pro členy zdarma`

/** Under „Kdo akci uvidí“ without Plus, while some free members-only events are left. */
export const membersOnlyLeftNote = (left: number): string => {
  const now =
    left === 1
      ? "Zbývá ti poslední akce jen pro členy zdarma."
      : `${left <= 4 ? "Zbývají ti" : "Zbývá ti"} ${freeMembersOnlyEvents(left)}.`
  return `${now} Další pak založíš s tarifem Plus.`
}

/** The same in Můj profil › Tarif, also when none is left. */
export const membersOnlyLeftLabel = (left: number): string => {
  if (left === 0) return "Akce skupiny jen pro členy zdarma už máš založené."
  if (left === 1) return "Zbývá 1 akce jen pro členy zdarma."
  return `${left <= 4 ? "Zbývají" : "Zbývá"} ${freeMembersOnlyEvents(left)}.`
}
