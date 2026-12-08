import { useRef, useState, type ReactNode } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { inviterQueryOptions } from "@/features/invites/api/invitesQueryOptions"
import type { Inviter } from "@/features/invites/api/invitesSchemas"
import { OnboardingInviteStep } from "@/features/invites/components/OnboardingInviteStep"
import { useInviteAnswer } from "@/features/invites/hooks/useInviteMutations"
import { answerInvite, pendingInvite } from "@/features/invites/lib/invite"

type Offer = { code: string; inviter: Inviter }

/**
 * The invite step of the onboarding (#406): `offer()` before the wizard moves on resolves at
 * once without a valid invite (none, invalid, one's own, already answered), else once
 * „{jméno} tě sem zve“ is answered. `step` is the dialog to render meanwhile.
 */
export function useOnboardingInvite(viewerId: string, from: string | undefined) {
  const queryClient = useQueryClient()
  const [offered, setOffered] = useState<Offer | null>(null)
  const done = useRef<() => void>(() => undefined)

  const offer = async (): Promise<void> => {
    const code = pendingInvite(from)
    if (!code) return
    // a blip (offline for a moment, a 5xx) is tried again; a 404 is an answer, not a failure
    const inviter = await queryClient
      .fetchQuery({
        ...inviterQueryOptions(code),
        retry: 2,
        retryDelay: (attempt) => 1000 * 2 ** attempt,
      })
      .catch(() => undefined)
    if (inviter === undefined) {
      // still failing: the onboarding goes on, but never silently drops the invite (QA-A213) —
      // the link leads a signed-in account to the inviter's profile, to add them from there
      toast.error(
        "Pozvánku od kamaráda se teď nepodařilo načíst. Otevři jeho odkaz znovu, přátelství mu pošleš z jeho profilu.",
        { duration: 10_000 },
      )
      return
    }
    // no such invite (404) or one's own: nothing to ask, ever
    if (!inviter || inviter.id === viewerId) {
      answerInvite()
      return
    }
    await new Promise<void>((resolve) => {
      done.current = resolve
      setOffered({ code, inviter })
    })
  }

  const finish = () => {
    answerInvite()
    setOffered(null)
    done.current()
  }

  const step: ReactNode = offered ? (
    <InviteStep
      key={offered.code}
      offer={offered}
      onDone={finish}
    />
  ) : null

  return { offer, step }
}

function InviteStep({ offer, onDone }: { offer: Offer; onDone: () => void }) {
  const answer = useInviteAnswer(offer.code)
  return (
    <OnboardingInviteStep
      inviter={offer.inviter}
      isSaving={answer.isPending}
      error={answer.isError ? answer.error.message : undefined}
      onAccept={() =>
        answer.mutate(true, {
          onSuccess: (state) => {
            toast.success(
              state === "friends"
                ? `${offer.inviter.nickname} je teď mezi přáteli.`
                : "Žádost odeslána. Až ji přijme, uvidíš, kam chodí.",
            )
            onDone()
          },
        })
      }
      onDecline={() => {
        // fire and forget: „Teď ne“ only tells the inviter who joined, so the onboarding goes
        // on at once; a failed call just means the inviter isn't told (and isn't claimed)
        answer.mutate(false)
        onDone()
      }}
    />
  )
}
