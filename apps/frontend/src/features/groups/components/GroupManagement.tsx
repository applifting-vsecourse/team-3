import { useRef, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Check, Crown, RefreshCw, X } from "lucide-react"
import { toast } from "sonner"

import { ManagementTabs } from "@/components/ManagementTabs/ManagementTabs"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { formatRequestTime } from "@/components/RequestDecision/formatRequestTime"
import { RejectRequestDialog } from "@/components/RequestDecision/RejectRequestDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { personLabel } from "@/lib/person"
import { cn } from "@/lib/utils"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { groupMembersQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { TransferAdminDialog } from "@/features/groups/components/TransferAdminDialog"
import { useDecideRequest, useTransferAdmin } from "@/features/groups/hooks/useGroupMutations"

type GroupManagementProps = {
  groupId: string
  /**
   * While the admin is alone and nobody asks (Figma D-07d – jen ty, #371): what comes next,
   * under the members instead of an empty column.
   */
  aloneNextStep?: ReactNode
}

/**
 * Requests and members of a group, for its admins (Figma D-07, D-07d).
 * Any admin approves or rejects a request, with the same steps, texts and
 * confirmation as an event's requests (D-03, #304); removing and blocking
 * members come with #63. Tabs on a phone, both lists on desktop — one tree,
 * so an open rejection survives crossing 768 px (#316).
 */
export function GroupManagement({ groupId, aloneNextStep }: GroupManagementProps) {
  const membersQuery = useQuery(groupMembersQueryOptions(groupId))

  if (membersQuery.error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Členy a žádosti se nepodařilo načíst</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-3">
          <span>Zkontroluj připojení a zkus to znovu.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void membersQuery.refetch()}
          >
            <RefreshCw className="size-4" />
            Zkusit znovu
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  if (!membersQuery.data) {
    return (
      <div
        className="flex flex-col gap-3"
        aria-busy
        aria-label="Načítám členy a žádosti"
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="flex items-center gap-3 py-3"
          >
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <GroupLists
      groupId={groupId}
      requests={membersQuery.data.requests}
      members={membersQuery.data.members}
      aloneNextStep={aloneNextStep}
    />
  )
}

type GroupListsProps = {
  groupId: string
  requests: GroupMemberEntry[]
  members: GroupMemberEntry[]
  aloneNextStep?: ReactNode
}

/**
 * The lists, mounted once the data is here. Both stay mounted whatever the data does: when
 * the last request is rejected, its dialog closes normally and the focus comes back to the
 * list (review #318) — the layout never swaps the tree, neither by the window's width (#316)
 * nor by the data (#371).
 */
function GroupLists({ groupId, requests, members, aloneNextStep }: GroupListsProps) {
  const isAlone = requests.length === 0 && members.length <= 1
  // alone from the start (D-07d – jen ty): no requests list until one arrives. Once requests
  // have shown, the list stays, so deciding the last one never hides the list the focus
  // comes back to (review #318, #382) — also when one arrived later (a refetch on focus)
  const [hasStartedAlone] = useState(isAlone)
  const [hasSeenRequests, setHasSeenRequests] = useState(requests.length > 0)
  if (requests.length > 0 && !hasSeenRequests) setHasSeenRequests(true)
  const isRequestsHidden = hasStartedAlone && !hasSeenRequests
  const requestsTitle = `Žádosti (${requests.length})`
  const membersTitle = `Členové (${members.length})`

  return (
    <div className="flex flex-col gap-8">
      <ManagementTabs
        defaultValue={hasStartedAlone ? "members" : "requests"}
        tabs={[
          {
            value: "requests",
            label: requestsTitle,
            isHidden: isRequestsHidden,
            content: (
              <section
                aria-labelledby="group-requests"
                className="flex flex-col gap-2"
              >
                <h2
                  id="group-requests"
                  className="text-lg font-semibold tracking-tight max-md:sr-only"
                >
                  {requestsTitle}
                </h2>
                <RequestList
                  groupId={groupId}
                  requests={requests}
                />
              </section>
            ),
          },
          {
            value: "members",
            label: membersTitle,
            content: (
              <section
                aria-labelledby="group-members"
                className="flex flex-col"
              >
                <h2
                  id="group-members"
                  className={cn(
                    "text-lg font-semibold tracking-tight",
                    // the tab names it on a phone, unless it is the only list
                    !isRequestsHidden && "max-md:sr-only",
                  )}
                >
                  {membersTitle}
                </h2>
                <MemberList
                  groupId={groupId}
                  members={members}
                />
              </section>
            ),
          },
        ]}
      />
      {/* alone and nobody asks: what comes next, under the lists (D-07d – jen ty) */}
      {isAlone ? aloneNextStep : null}
    </div>
  )
}

function RequestList({ groupId, requests }: { groupId: string; requests: GroupMemberEntry[] }) {
  const decide = useDecideRequest(groupId)
  // kept after closing, so the dialog's text doesn't vanish while it fades out
  const [rejecting, setRejecting] = useState<GroupMemberEntry | null>(null)
  const [isRejectOpen, setIsRejectOpen] = useState(false)
  // the focus comes back here after a rejection: the rejected row is gone (review #318)
  const listRef = useRef<HTMLDivElement>(null)
  // the rows whose decision is on its way: one mutation keeps only its last call's variables,
  // so a second row clicked meanwhile would unlock the first (review #318)
  const [deciding, setDeciding] = useState<ReadonlySet<string>>(new Set())
  const isDeciding = (request: GroupMemberEntry) => deciding.has(request.userId)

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

  return (
    // named, so a screen reader says where the focus came back to after a rejection
    <div
      ref={listRef}
      tabIndex={-1}
      role="region"
      aria-label="Žádosti o členství"
      className="outline-none"
    >
      {requests.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">Žádné žádosti o členství teď nečekají.</p>
      ) : (
        <ul>
          {requests.map((request) => (
            <li
              key={request.userId}
              className="border-b border-border py-3"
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
        // a rejected request is removed, so they may ask again (#46)
        description={`${rejecting ? personLabel(rejecting) : ""} uvidí na stránce skupiny zase „Požádat o členství“ a o členství může požádat znovu.`}
        onConfirm={() => (rejecting ? handle(rejecting, "reject") : Promise.resolve())}
      />
    </div>
  )
}

/**
 * The active members; an admin hands the group over to a member here (#466): who wants the
 * group kept passes it on and may then leave — the last admin can't. Afterwards the viewer is
 * a member, so the management is no longer theirs: back to the group's page.
 */
function MemberList({ groupId, members }: { groupId: string; members: GroupMemberEntry[] }) {
  const navigate = useNavigate()
  const transfer = useTransferAdmin(groupId)
  const [handingTo, setHandingTo] = useState<GroupMemberEntry | null>(null)
  const confirm = () => {
    if (!handingTo) return
    const { userId } = handingTo
    const name = personLabel(handingTo)
    transfer.mutate(userId, {
      onSuccess: () => {
        setHandingTo(null)
        toast.success(`Správcem skupiny je teď ${name}`)
        void navigate({ to: "/skupiny/$groupId", params: { groupId }, replace: true })
      },
      // the API's message says why (they left meanwhile, the group is inactive)
      onError: (error: Error) => toast.error(error.message),
    })
  }
  return (
    <>
      <ul>
        {members.map((member) => (
          <li
            key={member.userId}
            className="border-b border-border py-3"
          >
            <PersonRow
              name={member.nickname}
              fullName={member.fullName}
              userId={member.userId}
              description={member.role === "admin" ? "Správce skupiny" : "Člen skupiny"}
              actions={
                member.role === "member" ? (
                  <Button
                    variant="outline"
                    size="lg"
                    className="h-11"
                    aria-label={`Předat správcovství: ${personLabel(member)}`}
                    onClick={() => setHandingTo(member)}
                  >
                    <Crown />
                    Předat správcovství
                  </Button>
                ) : undefined
              }
            />
          </li>
        ))}
      </ul>
      <TransferAdminDialog
        memberName={handingTo ? personLabel(handingTo) : null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setHandingTo(null)
        }}
        isPending={transfer.isPending}
        onConfirm={confirm}
      />
    </>
  )
}
