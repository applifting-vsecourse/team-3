import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import {
  confirmedPaymentSchema,
  paymentSchema,
  promotedSchema,
  toppedSchema,
  type CreditSource,
  type Plans,
  type Product,
} from "@/features/premium/api/premiumSchemas"
import {
  paymentGatewayQueryOptions,
  type PendingPayment,
} from "@/features/premium/hooks/useCheckout"
import { formatPrice } from "@/features/premium/lib/premiumCopy"

export type CardInput = { cardNumber: string; expiry: string; cvc: string }

/**
 * „Zaplatit“ (#354): a pending payment on the first try, then the card. A declined card keeps
 * the same payment, so trying another card never makes a second one; paying it again is safe
 * (the API confirms once). Switching between a month and a year of Plus on the page makes a new
 * payment for the other product.
 */
export function usePay(
  viewerId: string,
  product: Product,
  plans: Plans | undefined,
  eventId: string | undefined,
  /** The page refreshes what the plan changes elsewhere, e.g. Najdi parťáka's limit (#473). */
  onPaid?: () => void,
) {
  const queryClient = useQueryClient()
  const gateway = useQuery(paymentGatewayQueryOptions())
  // Keep the amount and id together even when switching period or refreshing the plans.
  const [pending, setPending] = useState<Partial<Record<Product, PendingPayment>>>({})
  const remember = (payment: PendingPayment) =>
    setPending((previous) => ({ ...previous, [payment.product]: payment }))
  const paymentPlans = plans && {
    ...plans,
    prices: {
      plus: pending.plus?.amount ?? plans.prices.plus,
      plus_year: pending.plus_year?.amount ?? plans.prices.plus_year,
      topping: pending.topping?.amount ?? plans.prices.topping,
      promotion: pending.promotion?.amount ?? plans.prices.promotion,
    },
  }
  const hasNewPrice = paymentPlans?.prices[product] !== plans?.prices[product]
  const canCompare =
    paymentPlans?.prices.plus === plans?.prices.plus &&
    paymentPlans?.prices.plus_year === plans?.prices.plus_year
  const pay = useMutation({
    // the card is the mutation's variable: dropped from the cache as soon as the page is left
    gcTime: 0,
    mutationFn: async ({ card, amount }: { card: CardInput; amount: number }) => {
      let payment = pending[product]
      if (!payment) {
        const created = paymentSchema.parse(
          await api.post("payments", { json: { product, ...(eventId ? { eventId } : {}) } }).json(),
        )
        payment = { id: created.id, product, amount: created.amount }
        remember(payment)
      }
      // The card was submitted for the amount on the button. Only a new click can accept a change.
      if (payment.amount !== amount) {
        throw new Error(
          `Cena se změnila na ${formatPrice(payment.amount)}. Zkontroluj ji a potvrď platbu znovu.`,
        )
      }
      return confirmedPaymentSchema.parse(
        await api.post(`payments/${encodeURIComponent(payment.id)}/confirm`, { json: card }).json(),
      )
    },
    onSuccess: async (result) => {
      queryClient.setQueryData(premiumKeys.status(viewerId), result.premium)
      // the plan raises the friend-request limit (#473) and the dialog's balance
      await queryClient.invalidateQueries({ queryKey: premiumKeys.all() })
      onPaid?.()
    },
  })
  return {
    pay,
    paymentPlans,
    hasNewPrice,
    canCompare,
    onSimulated: remember,
    isGatewayPending: gateway.isPending,
    isAtStripe: gateway.data?.gateway === "stripe" && Object.keys(pending).length === 0,
  }
}

/** „Potvrdit“ in the topping dialog (#69): the event goes on top, the lists change. */
export function useTopEvent(
  eventId: string,
  /** The page refreshes the event and the lists, which belong to features/events. */
  onTopped?: () => void,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (expectedSource: CreditSource) =>
      toppedSchema.parse(
        await api
          .post(`events/${encodeURIComponent(eventId)}/topping`, { json: { expectedSource } })
          .json(),
      ),
    onSettled: async (_result, error) => {
      const refreshed = queryClient.invalidateQueries({ queryKey: premiumKeys.all() })
      onTopped?.()
      if (error) await refreshed
    },
  })
}

/**
 * „Promovat“ in the dialog (#104): the event is recommended to the people it fits; they hear
 * of it from the server's scheduler, not from this request.
 */
export function usePromoteEvent(eventId: string, onPromoted?: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (expectedSource: CreditSource) =>
      promotedSchema.parse(
        await api
          .post(`events/${encodeURIComponent(eventId)}/promotion`, { json: { expectedSource } })
          .json(),
      ),
    onSettled: async (_result, error) => {
      const refreshed = queryClient.invalidateQueries({ queryKey: premiumKeys.all() })
      onPromoted?.()
      if (error) await refreshed
    },
  })
}
