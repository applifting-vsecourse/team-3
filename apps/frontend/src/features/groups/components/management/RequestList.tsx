import { useRef, useState } from "react"
import { Ban, Check, Loader2, X } from "lucide-react"
import { toast } from "sonner"

import { PersonRow } from "@/components/PersonRow/PersonRow"
import { formatRequestTime } from "@/components/RequestDecision/formatRequestTime"
import { RejectRequestDialog } from "@/components/RequestDecision/RejectRequestDialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { useDecideRequest } from "@/features/groups/hooks/useGroupMutations"
import type { AskRemoval } from "@/features/groups/hooks/useMemberRemoval"
import { joinCountSentence } from "@/features/groups/lib/joinCountSentence"

import { MemberActionsMenu } from "./MemberActionsMenu"

export function RequestList({
  groupId,
  requests,
  onBlock,
  isRecruitingPaused,
}: {
  groupId: string
  requests: GroupMemberEntry[]
  onBlock: AskRemoval
  isRecruitingPaused?: boolean
}) {
  const decide = useDecideRequest(groupId)
  // kept after closing, so the dialog's text doesn't vanish while it fades out
  const [rejecting, setRejecting] = useState<GroupMemberEntry | null>(null)
  const [isRejectOpen, setIsRejectOpen] = useState(false)
  // the focus comes back here after a rejection: the rejected row is gone (review #318)
  const listRef = useRef<HTMLDivElement>(null)
  // „Schválit všechny“ (QA-A046), as an event's requests have it: one after another, one toast
  const [isApproveAllOpen, setIsApproveAllOpen] = useState(false)
  const [isApprovingAll, setIsApprovingAll] = useState(false)
  const approveAllTrigger = useRef<HTMLButtonElement>(null)
  // the rows whose decision is on its way: one mutation keeps only its last call's variables,
  // so a second row clicked meanwhile would unlock the first (review #318); while approving
  // all, every row — the one still waiting would go out twice
  const [deciding, setDeciding] = useState<ReadonlySet<string>>(new Set())
  const isDeciding = (request: GroupMemberEntry) => isApprovingAll || deciding.has(request.userId)

  // the same toasts as an event's requests (#304); the API's message says why it failed
  const handle = (request: GroupMemberEntry, decision: "approve" | "reject") => {
    setDeciding((rows) => new Set(rows).add(request.userId))
    return decide
      .mutateAsync({ userId: request.userId, decision })
      .then(
        () =>
          toast.success(
            decision === "approve"
              ? `Schváleno: ${personLabel(request)}`
              : `Zamítnuto: ${personLabel(request)}`,
          ),
        (error: Error) => {
          toast.error(error.message)
          throw error
        },
      )
      .finally(() =>
        setDeciding((rows) => {
          const next = new Set(rows)
          next.delete(request.userId)
          return next
        }),
      )
  }

  const approveAll = async () => {
    setIsApprovingAll(true)
    let approved = 0
    // the first refusal's reason, as one „Schválit“ says it: decided meanwhile, but also no
    // connection, the group deactivated or no admin any more (review #704)
    let reason: string | undefined
    for (const request of requests) {
      try {
        await decide.mutateAsync({ userId: request.userId, decision: "approve" })
        approved++
      } catch (error) {
        // the list reloads and shows what is left
        reason ??= (error as Error).message
      }
    }
    setIsApprovingAll(false)
    setIsApproveAllOpen(false)
    if (approved === requests.length) toast.success(`Schváleno žádostí: ${approved}`)
    else toast.error(`Schváleno ${approved} z ${requests.length}. ${reason}`)
  }

  return (
    // named, so a screen reader says where the focus came back to after a rejection
    <div
      ref={listRef}
      tabIndex={-1}
      role="region"
      aria-label="Žádosti o členství"
      className="outline-none"
    >
      {/* the list reloads after each approval: while it runs or is open, the dialog stays, even
          with one request left (as the rejection, review #318) */}
      {requests.length > 1 || isApproveAllOpen || isApprovingAll ? (
        <Dialog
          open={isApproveAllOpen}
          onOpenChange={(isOpen) => {
            // Esc, a click outside and the ✕ wait for the end: closing would hide how it went
            if (!isOpen && isApprovingAll) return
            setIsApproveAllOpen(isOpen)
          }}
        >
          <DialogTrigger asChild>
            <Button
              ref={approveAllTrigger}
              variant="outline"
              className="mb-2"
              disabled={isApprovingAll || deciding.size > 0}
            >
              Schválit všechny ({requests.length})
            </Button>
          </DialogTrigger>
          <DialogContent
            onCloseAutoFocus={(event) => {
              // all approved, the button gone with them: the list, not <body> (review #318)
              if (approveAllTrigger.current?.isConnected) return
              event.preventDefault()
              listRef.current?.focus()
            }}
          >
            <DialogHeader>
              <DialogTitle>Schválit všechny žádosti?</DialogTitle>
              <DialogDescription>
                {joinCountSentence(requests.length)} Každý dostane upozornění. Koho nechceš, zamítni
                nejdřív zvlášť.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button
                  variant="outline"
                  disabled={isApprovingAll}
                >
                  Zpět
                </Button>
              </DialogClose>
              <Button
                disabled={isApprovingAll}
                onClick={() => void approveAll()}
              >
                {isApprovingAll ? <Loader2 className="size-4 animate-spin" /> : null}
                Schválit všechny
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {requests.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">Žádné žádosti o členství teď nečekají.</p>
      ) : (
        <ul>
          {requests.map((request) => (
            <li
              key={request.userId}
              className="py-3"
            >
              <PersonRow
                name={request.nickname}
                fullName={request.fullName}
                userId={request.userId}
                description={formatRequestTime(request.since)}
                quote={request.message}
                actions={
                  <>
                    <Button
                      variant="outline"
                      size="lg"
                      className="h-11"
                      // a decision on this request is on its way: a second one would only fail
                      disabled={isDeciding(request)}
                      aria-label={`Zamítnout žádost: ${personLabel(request)}`}
                      onClick={() => {
                        setRejecting(request)
                        setIsRejectOpen(true)
                      }}
                    >
                      <X />
                      Zamítnout
                    </Button>
                    <Button
                      variant="outline"
                      size="lg"
                      className="h-11"
                      disabled={isDeciding(request)}
                      aria-label={`Schválit žádost: ${personLabel(request)}`}
                      onClick={() =>
                        handle(request, "approve").catch(() => {
                          // the toast says why
                        })
                      }
                    >
                      <Check />
                      Schválit
                    </Button>
                    <MemberActionsMenu
                      userId={request.userId}
                      name={personLabel(request)}
                      isDisabled={isDeciding(request)}
                      actions={[
                        {
                          label: "Zablokovat",
                          icon: <Ban aria-hidden />,
                          onSelect: () =>
                            onBlock(
                              {
                                userId: request.userId,
                                name: personLabel(request),
                                kind: "block-request",
                              },
                              listRef.current,
                            ),
                        },
                      ]}
                    />
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
      {/* outside the list: rejecting the last request doesn't unmount it mid-confirmation */}
      <RejectRequestDialog
        isOpen={isRejectOpen}
        onOpenChange={setIsRejectOpen}
        isPending={rejecting !== null && isDeciding(rejecting)}
        fallbackFocusRef={listRef}
        // a rejected request is removed, so they may ask again (#46), unless recruiting is
        // paused (#606)
        description={`${rejecting ? personLabel(rejecting) : ""} ${
          isRecruitingPaused
            ? "uvidí na stránce skupiny, že teď nenabírá nové členy. Znovu požádat půjde, až nábor zapneš."
            : "uvidí na stránce skupiny zase „Požádat o členství“ a o členství může požádat znovu."
        }`}
        onConfirm={() => (rejecting ? handle(rejecting, "reject") : Promise.resolve())}
      />
    </div>
  )
}
