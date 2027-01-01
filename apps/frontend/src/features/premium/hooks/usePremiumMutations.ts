import { useRef } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import {
  confirmedPaymentSchema,
  paymentSchema,
  promotedSchema,
  toppedSchema,
  type CreditSource,
  type Product,
} from "@/features/premium/api/premiumSchemas"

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
  eventId: string | undefined,
  /** The page refreshes what the plan changes elsewhere, e.g. Najdi parťáka's limit (#473). */
  onPaid?: () => void,
) {
  const queryClient = useQueryClient()
  const pending = useRef<{ id: string; product: Product } | undefined>(undefined)
  return useMutation({
    // the card is the mutation's variable: dropped from the cache as soon as the page is left
    gcTime: 0,
    mutationFn: async (card: CardInput) => {
      if (pending.current?.product !== product) {
        const created = paymentSchema.parse(
          await api.post("payments", { json: { product, ...(eventId ? { eventId } : {}) } }).json(),
        )
        pending.current = { id: created.id, product }
      }
      return confirmedPaymentSchema.parse(
        await api
          .post(`payments/${encodeURIComponent(pending.current.id)}/confirm`, { json: card })
          .json(),
      )
    },
    onSuccess: async (result) => {
      queryClient.setQueryData(premiumKeys.status(viewerId), result.premium)
      // the plan raises the friend-request limit (#473) and the dialog's balance
      await queryClient.invalidateQueries({ queryKey: premiumKeys.all() })
      onPaid?.()
    },
  })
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
