import { useEffect } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"

import { Seo } from "@/components/Seo"
import { apiErrorCode } from "@/lib/api-client"

import { partnersKeys } from "@/features/partners/api/partnersQueryOptions"
import type { CheckoutOrigin } from "@/features/premium/api/checkoutSchemas"
import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import {
  SETTLE_POLL_LIMIT,
  settleChecks,
  settledPaymentQueryOptions,
} from "@/features/premium/hooks/useCheckout"

import { PaidDone } from "./PaidDone"
import { PaidProblem } from "./PaidProblem"
import { PaidUnverified } from "./PaidUnverified"
import { PaidWaiting } from "./PaidWaiting"

type PaidPageProps = {
  viewerId: string
  viewerName: string
  /** From the address. It only says which payment to ask the server about. */
  paymentId: string | undefined
  origin: CheckoutOrigin | undefined
}

/**
 * /zaplaceno: the payer is back from Stripe. The server asks Stripe how the payment ended and
 * the page shows exactly that: paid, still waiting, or not paid. Until the server says „paid“
 * nothing here claims it. The page can be opened again later (the address stays in history):
 * the answer kept from the first visit is then neither shown nor written anywhere — the server
 * is asked once more, and it never gives anything twice.
 */
export function PaidPage({ viewerId, viewerName, paymentId, origin }: PaidPageProps) {
  const queryClient = useQueryClient()
  const paymentQuery = settledPaymentQueryOptions(paymentId ?? "", viewerId)
  const settled = useQuery({
    ...paymentQuery,
    enabled: paymentId !== undefined,
    refetchOnMount: "always",
    // The receipt can stay open while Plus expires or another tab spends the last credit.
    // The server returns today's balance for an already confirmed payment without charging again.
    // Leave waiting payments on their own bounded polling schedule.
    refetchOnWindowFocus: (query) => (query.state.data?.state === "paid" ? "always" : false),
  })
  // only what the server said during this visit, an older answer holds an older status; a
  // failed ask counts as „fetched“ too and leaves the old answer in place, so success it must be
  const data = settled.isFetchedAfterMount && settled.isSuccess ? settled.data : undefined
  const state = data?.state
  const premium = data?.premium
  const isOutOfChecks =
    settleChecks(queryClient.getQueryState(paymentQuery.queryKey)) >= SETTLE_POLL_LIMIT
  const isUnknown = paymentId === undefined || apiErrorCode(settled.error) === "PAYMENT_NOT_FOUND"
  // a dropped connection between two checks isn't worth a word: the next one comes by itself
  const isUnverified = settled.isError && (settled.data?.state !== "waiting" || isOutOfChecks)

  useEffect(() => {
    if (state !== "paid" || !premium) return
    queryClient.setQueryData(premiumKeys.status(viewerId), premium)
    void queryClient.invalidateQueries({ queryKey: premiumKeys.all() })
    // Plus raises the daily limit of Najdi parťáka
    void queryClient.invalidateQueries({ queryKey: partnersKeys.all() })
  }, [state, premium, queryClient, viewerId])

  return (
    <>
      <Seo title="Zaplaceno" />
      {isUnknown ? (
        <PaidProblem kind="unknown" />
      ) : isUnverified ? (
        <PaidUnverified
          isChecking={settled.isFetching}
          onCheck={() => void settled.refetch()}
        />
      ) : !data || data.state === "waiting" ? (
        <PaidWaiting
          isOnlyManual={state === "waiting" && isOutOfChecks}
          isChecking={settled.isFetching}
          onCheck={() => void settled.refetch()}
        />
      ) : data.state === "paid" ? (
        <PaidDone
          settled={data}
          viewerId={viewerId}
          viewerName={viewerName}
          origin={origin}
        />
      ) : (
        <PaidProblem
          kind={data.state}
          eventId={data.payment.eventId}
        />
      )}
    </>
  )
}
