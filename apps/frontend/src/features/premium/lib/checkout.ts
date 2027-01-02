import { ROUTES } from "@/app/routes"

import type { CheckoutOrigin } from "@/features/premium/api/checkoutSchemas"
import type { Plans, PremiumStatus, Product } from "@/features/premium/api/premiumSchemas"

import {
  formatPlanDay,
  formatPrice,
  isPlusProduct,
  promotionsLeftLabel,
  toppingsLeftLabel,
  type PlusDialogContext,
} from "./premiumCopy"

/** What the app says when the payer comes back from Stripe without paying. */
export const CANCELLED_MESSAGE =
  "Platba se nedokončila. Nic jsme ti nestrhli, můžeš to zkusit znovu."

/** Under every state of „Zaplaceno“: no money moved. */
export const TEST_PAYMENT_NOTE = "Testovací platba, peníze se nestrhly."

/**
 * Only Stripe's hosted page: the server checks the address too, this keeps a wrong answer from
 * sending the browser anywhere else.
 */
export function isStripeCheckoutUrl(url: string | null | undefined): url is string {
  if (!url) return false
  try {
    const { protocol, hostname } = new URL(url)
    return protocol === "https:" && hostname === "checkout.stripe.com"
  } catch {
    return false
  }
}

/** A payment already opened at Stripe: its page can be opened again without making another. */
export type OpenCheckout = { paymentId: string; url: string }

/** Where a purchase in a dialog was started. */
export const originOf = (
  context: PlusDialogContext | undefined,
  eventId: string | undefined,
): CheckoutOrigin => {
  if (eventId) return context === "topping" || context === "promotion" ? context : "event"
  return context === "partners" ? "partners" : "plans"
}

/** Where a button of „Zaplaceno“ leads. `promote` and `top` open the event's dialog to confirm. */
export type PaidTarget =
  | { kind: "promote" | "top" | "event"; eventId: string }
  | {
      kind: "page"
      to:
        | typeof ROUTES.profile
        | typeof ROUTES.partners
        | typeof ROUTES.plans
        | typeof ROUTES.events
        | typeof ROUTES.myEvents
    }

export type PaidAction = { label: string; target: PaidTarget }

/** The main button of „Zaplaceno“, the sentence over it and the quiet way back under it. */
export type PaidSteps = { primary: PaidAction; note: string | null; back: PaidAction | null }

const BACK_LABEL = "Vrátit se zpátky"

/**
 * The page the purchase started on. An event only when the payment itself carries it — the
 * address alone can't name one. A place nobody knows is Akce.
 */
function paidOrigin(origin: CheckoutOrigin | undefined, eventId: string | null): PaidTarget {
  const isFromEvent =
    origin === undefined || origin === "event" || origin === "topping" || origin === "promotion"
  if (eventId && isFromEvent) {
    // back in the dialog the payer left: its tab opens again
    if (origin === "topping") return { kind: "top", eventId }
    if (origin === "promotion") return { kind: "promote", eventId }
    return { kind: "event", eventId }
  }
  if (origin === "partners") return { kind: "page", to: ROUTES.partners }
  if (origin === "profile") return { kind: "page", to: ROUTES.profile }
  if (origin === "plans") return { kind: "page", to: ROUTES.plans }
  return { kind: "page", to: ROUTES.events }
}

/**
 * Plus, wherever it was bought, leads to what it gives; the way back to where the payer came
 * from is the quiet second button. One topping or promotion bought at an event: paying only
 * fills the balance. Reopening the receipt later must not invite the organizer to confirm
 * an action already taken. From the plans page the organizer can choose an event instead.
 */
export function paidSteps({
  origin,
  product,
  eventId,
  isHeld = true,
  refusal,
}: {
  origin: CheckoutOrigin | undefined
  product: Product
  eventId: string | null
  /** False on a later visit, once what was bought is no longer there: then only the way back. */
  isHeld?: boolean
  /** null means the server allows the action. An absent value means we do not know yet. */
  refusal?: string | null
}): PaidSteps {
  const back: PaidAction = { label: BACK_LABEL, target: paidOrigin(origin, eventId) }
  // The payer can have handed over the group since buying the credit. Don't link
  // back to a dialog they no longer own, or even to an event they may not see.
  if (!isPlusProduct(product) && (refusal === "NOT_ORGANIZER" || refusal === "EVENT_NOT_FOUND")) {
    return {
      primary: {
        label: isHeld ? "Moje akce" : BACK_LABEL,
        target: { kind: "page", to: ROUTES.myEvents },
      },
      note: isHeld ? "Tuhle akci už nemůžeš zviditelnit. Kredit můžeš využít u jiné akce." : null,
      back: null,
    }
  }
  if (!isHeld) {
    // to the event itself, not into its dialog: nothing more is offered here
    const { target } = back
    const plain: PaidTarget =
      target.kind === "top" || target.kind === "promote"
        ? { kind: "event", eventId: target.eventId }
        : target
    return { primary: { label: BACK_LABEL, target: plain }, note: null, back: null }
  }
  if (isPlusProduct(product)) {
    return {
      primary: {
        label: "Podívat se, co s Plus umíš",
        target: { kind: "page", to: ROUTES.profile },
      },
      note: null,
      back,
    }
  }
  if (!eventId) {
    return {
      primary: { label: "Moje akce", target: { kind: "page", to: ROUTES.myEvents } },
      note: null,
      back: null,
    }
  }
  const backToEvent: PaidAction = { label: "Zpět na akci", target: { kind: "event", eventId } }
  if (refusal) {
    const note =
      refusal === "ALREADY_RECOMMENDED"
        ? "Akce už je promovaná."
        : refusal === "ALREADY_PROMOTED"
          ? "Akce už je topovaná."
          : "Kredit můžeš využít u jiné akce."
    return { primary: backToEvent, note, back: null }
  }
  if (product === "topping") {
    return {
      primary: { label: "Topovat akci", target: { kind: "top", eventId } },
      note:
        refusal === null
          ? "Akce ještě topovaná není, stačí to potvrdit."
          : "Topování potvrdíš v detailu akce.",
      back: backToEvent,
    }
  }
  return {
    primary: { label: "Promovat akci", target: { kind: "promote", eventId } },
    note:
      refusal === null
        ? "Akce ještě promovaná není, stačí to potvrdit."
        : "Promování potvrdíš v detailu akce.",
    back: backToEvent,
  }
}

/**
 * Whether what the payment bought is there now, by the status the server sends with it: Plus
 * running, or at least one topping or promotion left. The page can be opened again long after
 * paying, and then it must not claim what today's status doesn't hold.
 */
export const isPaidHeld = (product: Product, premium: PremiumStatus): boolean =>
  isPlusProduct(product)
    ? premium.plan === "plus"
    : (product === "promotion" ? premium.promotions : premium.toppings).total > 0

/**
 * „Máš HobbyHub Plus“, or what one purchase added: „Máš 1 promování“, „Máš 2 topování“. Once
 * it is no longer there, only that it was paid — why it is gone the page doesn't know.
 */
export function paidTitle(product: Product, premium: PremiumStatus): string {
  if (!isPaidHeld(product, premium)) {
    if (isPlusProduct(product)) return "Platba za HobbyHub Plus proběhla"
    return product === "promotion" ? "Platba za promování proběhla" : "Platba za topování proběhla"
  }
  if (isPlusProduct(product)) return "Máš HobbyHub Plus"
  return product === "promotion"
    ? `Máš ${premium.promotions.total} promování`
    : `Máš ${premium.toppings.total} topování`
}

/** Under the title: until when Plus holds, or what was paid. */
export function paidLine(product: Product, amount: number, premium: PremiumStatus): string {
  if (isPlusProduct(product)) {
    if (!isPaidHeld(product, premium)) {
      return `Zaplaceno, ${formatPrice(amount)}. Teď už Plus neplatí.`
    }
    if (premium.plusValidUntil) return `Platí do ${formatPlanDay(premium.plusValidUntil)}.`
  }
  return `Zaplaceno, ${formatPrice(amount)}.`
}

/** A reopened receipt shows the remaining monthly allocation, never credits spent earlier. */
export function paidPlusBenefit(
  origin: CheckoutOrigin | undefined,
  product: Product,
  premium: PremiumStatus,
  plans: Plans | undefined,
): string | null {
  if (origin === "partners" && plans) {
    return `Teď můžeš přidat až ${plans.friendRequestsPerDay.plus} lidí denně.`
  }
  if (product === "plus_year" && plans) {
    return `Každý měsíc na tebe čekají ${plans.plusToppingsPerMonth} topování a ${plans.plusPromotionsPerMonth} promování.`
  }
  const toppings = premium.toppings.fromPlan
  const promotions = premium.promotions.fromPlan
  if (toppings && promotions) {
    return `Čekají na tebe ${toppings} topování a ${promotions} promování.`
  }
  if (toppings) return toppingsLeftLabel(toppings) + "."
  if (promotions) return promotionsLeftLabel(promotions) + "."
  return null
}
