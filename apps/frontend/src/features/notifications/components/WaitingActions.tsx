import { useState, type RefObject } from "react"
import { Check, Loader2, X } from "lucide-react"
import { toast } from "sonner"

import { RejectRequestDialog } from "@/components/RequestDecision/RejectRequestDialog"
import { Button } from "@/components/ui/button"

import type { WaitingDecision } from "@/features/notifications/api/notificationsSchemas"
import { useWaitingDecision, type Answer } from "@/features/notifications/hooks/useWaitingDecision"

type WaitingActionsProps = {
  id: string
  decision: WaitingDecision
  /** Where the focus goes once the row is gone: the list, not <body> (review #318). */
  fallbackFocusRef: RefObject<HTMLElement | null>
}

/** What the applicant sees after a rejection, as the management pages say it (Figma D-03a). */
const rejectionNote = ({ kind, name }: WaitingDecision): string =>
  kind === "event"
    ? `${name} uvidí na detailu akce, že žádost byla zamítnuta, a novou na tuhle akci už poslat nepůjde.`
    : `${name} o členství může požádat znovu.`

const doneToast = ({ kind, name }: WaitingDecision, answer: Answer): string => {
  if (kind === "friend") {
    return answer === "approve" ? `${name} je teď mezi přáteli.` : "Žádost zamítnuta."
  }
  return answer === "approve" ? `Schváleno: ${name}` : `Zamítnuto: ${name}`
}

/**
 * „Zamítnout“ and „Schválit“ (a friendship: „Přijmout“) under a „Čeká na tebe“ row (N13, #596,
 * Figma C-07, C-07d). Approving is one click; rejecting a request to an event or a group asks
 * first, as on its management page (D-03a); a friendship is refused quietly, as in Parťáci.
 */
export function WaitingActions({ id, decision, fallbackFocusRef }: WaitingActionsProps) {
  const decide = useWaitingDecision()
  const [isRejectOpen, setIsRejectOpen] = useState(false)
  const [answering, setAnswering] = useState<Answer | null>(null)

  const answer = (choice: Answer) => {
    setAnswering(choice)
    return decide.mutateAsync({ id, decision, answer: choice }).then(
      () => {
        // the list is asked again before this: the row is gone already, or (decided elsewhere
        // meanwhile) still here to try again
        setAnswering(null)
        toast.success(doneToast(decision, choice))
        // the row leaves „Čeká na tebe“ with its buttons: the focus stays in the list
        fallbackFocusRef.current?.focus()
      },
      (error: Error) => {
        setAnswering(null)
        toast.error(error.message)
        throw error
      },
    )
  }
  // a failure is told by the toast; the row stays to try again
  const answerQuietly = (choice: Answer) => void answer(choice).catch(() => undefined)
  const isPending = answering !== null
  const shouldAskFirst = decision.kind !== "friend"

  return (
    <div className="flex gap-2 pb-3 pl-5">
      <Button
        variant="ghost"
        size="sm"
        disabled={isPending}
        onClick={() => (shouldAskFirst ? setIsRejectOpen(true) : answerQuietly("reject"))}
      >
        {answering === "reject" && !shouldAskFirst ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <X aria-hidden />
        )}
        Zamítnout<span className="sr-only">: {decision.name}</span>
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={isPending}
        onClick={() => answerQuietly("approve")}
      >
        {answering === "approve" ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Check aria-hidden />
        )}
        {decision.kind === "friend" ? "Přijmout" : "Schválit"}
        <span className="sr-only">: {decision.name}</span>
      </Button>
      {shouldAskFirst ? (
        <RejectRequestDialog
          isOpen={isRejectOpen}
          onOpenChange={setIsRejectOpen}
          description={rejectionNote(decision)}
          isPending={answering === "reject"}
          fallbackFocusRef={fallbackFocusRef}
          onConfirm={() => answer("reject")}
        />
      ) : null}
    </div>
  )
}
