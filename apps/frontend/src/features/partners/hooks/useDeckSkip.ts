import { useRef, type Dispatch } from "react"
import { toast } from "sonner"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { usePartnerSkip, usePartnerUnskip } from "@/features/partners/hooks/usePartnerActions"
import { announce, type DeckAction } from "@/features/partners/lib/partnerDeck"
import { GONE_MESSAGE, skipRefusal } from "@/features/partners/lib/partnerRefusal"

/** „Teď ne“ and „Vrátit“: a skip is sent at once, a failure brings the card back with a toast. */
export function useDeckSkip(dispatch: Dispatch<DeckAction>, say: (message: string) => void) {
  const skip = usePartnerSkip()
  const unskip = usePartnerUnskip()
  const pendingSkips = useRef(new Map<string, Promise<void>>())

  const send = (partner: Partner, after: Partner | undefined) => {
    say(announce("skip", partner, after))
    const sent = skip.mutateAsync(partner.id).catch((error: unknown) => {
      // nobody left to skip: the card stays away
      if (skipRefusal(error) === "gone") {
        toast.error(GONE_MESSAGE)
        return
      }
      dispatch({ type: "failed", partner })
      toast.error(
        (error instanceof Error && error.message) || "Přeskočení se nepovedlo. Zkus to znovu.",
      )
    })
    pendingSkips.current.set(partner.id, sent)
    void sent.finally(() => {
      if (pendingSkips.current.get(partner.id) === sent) pendingSkips.current.delete(partner.id)
    })
  }

  const undo = (partner: Partner) => {
    dispatch({ type: "undo" })
    say(announce("undo", partner, undefined))
    // a skip still on its way would land after the undo and hide the person again: wait for it
    const pending = pendingSkips.current.get(partner.id) ?? Promise.resolve()
    void pending.then(() =>
      unskip.mutate(partner.id, {
        onError: (error) => {
          // the skip stays on the server: it goes again, unless the card was acted on meanwhile
          dispatch({ type: "skip", partner })
          toast.error(error.message || "Vrátit se nepovedlo. Zkus to znovu.")
        },
      }),
    )
  }

  return { send, undo }
}
