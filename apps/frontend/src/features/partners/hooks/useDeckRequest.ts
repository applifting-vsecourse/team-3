import { useLayoutEffect, useRef, useState, type Dispatch } from "react"
import { toast } from "sonner"

import { apiErrorCode } from "@/lib/api-client"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { usePartnerRequest } from "@/features/partners/hooks/usePartnerActions"
import { buzz } from "@/features/partners/lib/deckMotion"
import { announce, type DeckAction } from "@/features/partners/lib/partnerDeck"
import {
  GONE_MESSAGE,
  requestRefusal,
  withdrawnMessage,
} from "@/features/partners/lib/partnerRefusal"

type Options = {
  dispatch: Dispatch<DeckAction>
  say: (message: string) => void
  /** The deck's first page now: a fresher one replaces what the last answer said. */
  firstPage: unknown
  /** The count the first page brought. */
  pageLeft: number
  /** True when the dialog already explains why the request was refused. */
  onRequestBlocked: () => boolean
  onFriendsChanged?: () => Promise<unknown>
  onMatch?: (partner: Partner) => void
}

/**
 * „Přidat“: sent at once, a failure brings the card back with a toast. Accepting someone who
 * asked first is a match. `left`: the requests left today, as the last answer said it.
 */
export function useDeckRequest({ dispatch, say, firstPage, pageLeft, ...options }: Options) {
  const request = usePartnerRequest(options.onFriendsChanged)
  const [match, setMatch] = useState<Partner>()
  // what the last „Přidat“ answered, as long as no fresher first page came meanwhile
  const [answered, setAnswered] = useState<{ left: number; after: unknown }>()
  const left = answered && answered.after === firstPage ? answered.left : pageLeft

  // A refusal can arrive after a refetch has already renewed the daily allowance.
  const { onRequestBlocked } = options
  const latest = useRef({ firstPage, pageLeft, onRequestBlocked })
  useLayoutEffect(() => {
    latest.current = { firstPage, pageLeft, onRequestBlocked }
  }, [firstPage, pageLeft, onRequestBlocked])

  const send = (partner: Partner, after: Partner | undefined) =>
    request.mutate(partner, {
      onSuccess: (result) => {
        setAnswered({ left: result.limit.left, after: firstPage })
        if (result.state !== "friends") {
          say(announce("request", partner, after))
          return
        }
        buzz([20, 40, 20])
        say(announce("match", partner, after))
        setMatch(partner)
        options.onMatch?.(partner)
      },
      onError: (error) => {
        const refusal = requestRefusal(error)
        if (refusal === "gone") {
          toast.error(GONE_MESSAGE)
          return
        }
        if (refusal === "done") {
          say(announce(partner.hasRequestedMe ? "match" : "request", partner, after))
          return
        }
        if (refusal === "withdrawn") {
          // the card comes back as anyone else's: adding them now would be my own request
          dispatch({ type: "failed", partner: { ...partner, hasRequestedMe: false } })
          toast.error(withdrawnMessage(left))
          return
        }
        dispatch({ type: "failed", partner })
        if (refusal === "limit") {
          // A second tab can use the last request. The write throttle also answers 429.
          const code = apiErrorCode(error)
          if (code === "FRIEND_REQUEST_DAILY_LIMIT" || code === undefined) {
            setAnswered({ left: 0, after: firstPage })
            const page = latest.current
            const isStillLimited = page.firstPage === firstPage || page.pageLeft === 0
            if (
              code === "FRIEND_REQUEST_DAILY_LIMIT" &&
              isStillLimited &&
              page.onRequestBlocked()
            ) {
              return
            }
          }
        }
        toast.error(error.message || "Žádost se nepodařilo odeslat. Zkus to znovu.")
      },
    })

  return { send, left, match, closeMatch: () => setMatch(undefined) }
}
