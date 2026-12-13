import { useRef, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Ban, Check, Crown, Loader2, RefreshCw, UserMinus, X } from "lucide-react"
import { toast } from "sonner"

import { ManagementTabs } from "@/components/ManagementTabs/ManagementTabs"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { formatRequestTime } from "@/components/RequestDecision/formatRequestTime"
import { RejectRequestDialog } from "@/components/RequestDecision/RejectRequestDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { Skeleton } from "@/components/ui/skeleton"
import { personLabel } from "@/lib/person"
import { PRAGUE_TZ } from "@/lib/time"
import { cn } from "@/lib/utils"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { groupMembersQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import {
  MemberActionsMenu,
  memberActionsTrigger,
} from "@/features/groups/components/MemberActionsMenu"
import { RemoveMemberDialog, type Removal } from "@/features/groups/components/RemoveMemberDialog"
import { TransferAdminDialog } from "@/features/groups/components/TransferAdminDialog"
import {
  useDecideRequest,
  useRemoveMember,
  useTransferAdmin,
  useUnblockMember,
} from "@/features/groups/hooks/useGroupMutations"

type GroupManagementProps = {
  groupId: string
  /**
   * While the admin is alone and nobody asks (Figma D-07d – jen ty, #371): what comes next,
   * under the members instead of an empty column.
   */
  aloneNextStep?: ReactNode
  /** The group paused recruiting (#606): a rejected applicant can't ask again for now. */
  isRecruitingPaused?: boolean
}

/**
 * Requests and members of a group, for its admins (Figma D-07, D-07d).
 * Any admin approves or rejects a request, with the same steps, texts and
 * confirmation as an event's requests (D-03, #304). A member can be removed
 * or blocked, an applicant blocked, each confirmed first; the blocked are
 * listed under the members and can be unblocked (#63). Tabs on a phone, both
 * lists on desktop — one tree, so an open dialog survives crossing 768 px
 * (#316).
 */
export function GroupManagement({
  groupId,
  aloneNextStep,
  isRecruitingPaused,
}: GroupManagementProps) {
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
      blocked={membersQuery.data.blocked}
      aloneNextStep={aloneNextStep}
      isRecruitingPaused={isRecruitingPaused}
    />
  )
}

type GroupListsProps = {
  groupId: string
  requests: GroupMemberEntry[]
  members: GroupMemberEntry[]
  blocked: GroupMemberEntry[]
  aloneNextStep?: ReactNode
  isRecruitingPaused?: boolean
}

/**
 * The lists, mounted once the data is here. Both stay mounted whatever the data does: when
 * the last request is rejected, its dialog closes normally and the focus comes back to the
 * list (review #318) — the layout never swaps the tree, neither by the window's width (#316)
 * nor by the data (#371).
 */
function GroupLists({
  groupId,
  requests,
  members,
  blocked,
  aloneNextStep,
  isRecruitingPaused,
}: GroupListsProps) {
  const isAlone = requests.length === 0 && members.length <= 1
  // alone from the start (D-07d – jen ty): no requests list until one arrives. Once requests
  // have shown, the list stays, so deciding the last one never hides the list the focus
  // comes back to (review #318, #382) — also when one arrived later (a refetch on focus)
  const [hasStartedAlone] = useState(isAlone)
  const [hasSeenRequests, setHasSeenRequests] = useState(requests.length > 0)
  if (requests.length > 0 && !hasSeenRequests) setHasSeenRequests(true)
  const isRequestsHidden = hasStartedAlone && !hasSeenRequests
  // nothing waiting when it opens: the members, not an empty „Žádosti (0)“ (QA-A287); decided
  // once, so deciding the last request doesn't switch the tab under the focus
  const [shouldOpenOnMembers] = useState(hasStartedAlone || requests.length === 0)
  const requestsTitle = `Žádosti (${requests.length})`
  const membersTitle = `Členové (${members.length})`
  // once shown, the list stays: unblocking the last one doesn't hide where the focus is (#63)
  const [hasSeenBlocked, setHasSeenBlocked] = useState(blocked.length > 0)
  if (blocked.length > 0 && !hasSeenBlocked) setHasSeenBlocked(true)
  const removal = useMemberRemoval(groupId, isRecruitingPaused === true)

  return (
    <div className="flex flex-col gap-8">
      <ManagementTabs
        defaultValue={shouldOpenOnMembers ? "members" : "requests"}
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
                  isRecruitingPaused={isRecruitingPaused}
                  requests={requests}
                  onBlock={removal.ask}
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
                  onRemove={removal.ask}
                />
                {hasSeenBlocked ? (
                  <BlockedList
                    groupId={groupId}
                    blocked={blocked}
                  />
                ) : null}
              </section>
            ),
          },
        ]}
      />
      {removal.dialog}
      {/* alone and nobody asks: what comes next, under the lists (D-07d – jen ty) */}
      {isAlone ? aloneNextStep : null}
    </div>
  )
}

type AskRemoval = (removal: Removal, fallback: HTMLElement | null) => void

/**
 * Removing and blocking (#63), from either list: one confirmation that says what follows, then
 * the toast. The focus goes back to the row's „⋯“, or — once the row is gone — to its list.
 */
function useMemberRemoval(
  groupId: string,
  isRecruitingPaused: boolean,
): { ask: AskRemoval; dialog: ReactNode } {
  const remove = useRemoveMember(groupId)
  const [removal, setRemoval] = useState<Removal | null>(null)
  const focusTarget = useRef<{ userId: string; fallback: HTMLElement | null } | null>(null)
  const ask: AskRemoval = (next, fallback) => {
    focusTarget.current = { userId: next.userId, fallback }
    setRemoval(next)
  }
  const confirm = () => {
    if (!removal) return
    const { userId, name, kind } = removal
    remove.mutate(
      { userId, action: kind === "remove" ? "remove" : "block" },
      {
        // the lists have refetched by now (the mutation waits for them): the row is gone
        onSuccess: () => {
          setRemoval(null)
          toast.success(kind === "remove" ? `Odebráno: ${name}` : `Zablokováno: ${name}`)
        },
        // the API's message says why (they left meanwhile, another admin was first)
        onError: (error: Error) => toast.error(error.message),
      },
    )
  }
  return {
    ask,
    dialog: (
      <RemoveMemberDialog
        removal={removal}
        isRecruitingPaused={isRecruitingPaused}
        onOpenChange={(isOpen) => {
          if (!isOpen) setRemoval(null)
        }}
        isPending={remove.isPending}
        onConfirm={confirm}
        returnFocus={() => {
          const target = focusTarget.current
          if (!target) return
          ;(memberActionsTrigger(target.fallback, target.userId) ?? target.fallback)?.focus()
        }}
      />
    ),
  }
}

function RequestList({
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

/**
 * The active members; an admin hands the group over to a member here (#466): who wants the
 * group kept passes it on and may then leave — the last admin can't. Afterwards the viewer is
 * a member, so the management is no longer theirs: back to the group's page.
 */
/**
 * „Člen skupiny · přes odkaz“ (#352): whoever came through an invite nobody approved, so the
 * admins can tell — and remove someone they didn't mean to invite.
 */
const memberDescription = (member: GroupMemberEntry): string => {
  const role = member.role === "admin" ? "Správce skupiny" : "Člen skupiny"
  if (member.joinedVia === "link") return `${role} · přes odkaz s pozvánkou`
  if (member.joinedVia === "email") return `${role} · přes pozvánku e-mailem`
  return role
}

function MemberList({
  groupId,
  members,
  onRemove,
}: {
  groupId: string
  members: GroupMemberEntry[]
  onRemove: AskRemoval
}) {
  const navigate = useNavigate()
  // the focus comes back here after a removal: the row is gone (#63)
  const listRef = useRef<HTMLDivElement>(null)
  const transfer = useTransferAdmin(groupId)
  const [isHandingOver, setIsHandingOver] = useState(false)
  // N39 (N2): one „Předat správcovství…“ under the members, the dialog asks to whom
  const candidates = members
    .filter((member) => member.role === "member")
    .map((member) => ({ userId: member.userId, name: personLabel(member) }))
  // mutateAsync, not mutate's callbacks (QA-A331, as #690): the refetched group says the viewer
  // is no admin any more, the page swaps this list for its notice, and a callback of an
  // unmounted component would never run — no toast, no way on (as DeactivateGroupButton)
  const confirm = async ({ userId, name }: { userId: string; name: string }) => {
    try {
      await transfer.mutateAsync(userId)
    } catch (error) {
      // the API's message says why (they left meanwhile, the group is inactive)
      toast.error((error as Error).message)
      return
    }
    setIsHandingOver(false)
    toast.success(`Správcem skupiny je teď ${name}`)
    void navigate({ to: "/skupiny/$groupId", params: { groupId }, replace: true })
  }
  return (
    <div
      ref={listRef}
      tabIndex={-1}
      role="region"
      aria-label="Členové skupiny"
      className="outline-none"
    >
      {/* N39: no lines between the rows; desktop three equal columns (Figma D-07d) */}
      <ul className="grid grid-cols-1 gap-x-6 lg:grid-cols-3">
        {members.map((member) => (
          <li
            key={member.userId}
            className="min-w-0 py-3"
          >
            <PersonRow
              name={member.nickname}
              fullName={member.fullName}
              userId={member.userId}
              description={memberDescription(member)}
              actions={
                member.role === "member" ? (
                  <>
                    <MemberActionsMenu
                      userId={member.userId}
                      name={personLabel(member)}
                      actions={[
                        {
                          label: "Odebrat ze skupiny",
                          icon: <UserMinus aria-hidden />,
                          onSelect: () =>
                            onRemove(
                              { userId: member.userId, name: personLabel(member), kind: "remove" },
                              listRef.current,
                            ),
                        },
                        {
                          label: "Zablokovat",
                          icon: <Ban aria-hidden />,
                          onSelect: () =>
                            onRemove(
                              {
                                userId: member.userId,
                                name: personLabel(member),
                                kind: "block-member",
                              },
                              listRef.current,
                            ),
                        },
                      ]}
                    />
                  </>
                ) : undefined
              }
            />
          </li>
        ))}
      </ul>
      {candidates.length > 0 ? (
        <Button
          variant="ghost"
          className="h-10 self-start px-2"
          onClick={() => setIsHandingOver(true)}
        >
          <Crown />
          Předat správcovství…
        </Button>
      ) : null}
      <TransferAdminDialog
        candidates={candidates}
        isOpen={isHandingOver}
        onOpenChange={setIsHandingOver}
        isPending={transfer.isPending}
        onConfirm={confirm}
      />
    </div>
  )
}

/**
 * „Zablokovaní“ (#63): who an admin blocked, the newest first, each with „Odblokovat“ — one
 * tap, nothing is lost by it: they may then join or ask again, as anyone. Shown once someone
 * is blocked, and kept after unblocking the last one, so the focus has somewhere to stay.
 */
function BlockedList({ groupId, blocked }: { groupId: string; blocked: GroupMemberEntry[] }) {
  const unblock = useUnblockMember(groupId)
  const listRef = useRef<HTMLDivElement>(null)
  const [unblocking, setUnblocking] = useState<ReadonlySet<string>>(new Set())
  const title = `Zablokovaní (${blocked.length})`
  const handle = (entry: GroupMemberEntry) => {
    setUnblocking((rows) => new Set(rows).add(entry.userId))
    unblock.mutate(entry.userId, {
      onSuccess: () => {
        toast.success(`Odblokováno: ${personLabel(entry)}`)
        // the row is gone: the focus stays in the list
        listRef.current?.focus()
      },
      onError: (error: Error) => toast.error(error.message),
      onSettled: () =>
        setUnblocking((rows) => {
          const next = new Set(rows)
          next.delete(entry.userId)
          return next
        }),
    })
  }
  return (
    <section
      aria-labelledby="group-blocked"
      className="flex flex-col pt-8"
    >
      {/* a part of the members' section, under its „Členové“ */}
      <h3
        id="group-blocked"
        className="text-lg font-semibold tracking-tight"
      >
        {title}
      </h3>
      <div
        ref={listRef}
        tabIndex={-1}
        role="region"
        aria-label="Zablokovaní uživatelé"
        className="outline-none"
      >
        {blocked.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Nikdo teď není zablokovaný.</p>
        ) : (
          <ul>
            {blocked.map((entry) => (
              <li
                key={entry.userId}
                className="py-3"
              >
                <PersonRow
                  name={entry.nickname}
                  fullName={entry.fullName}
                  userId={entry.userId}
                  description={`Blokace od ${formatBlockedSince(entry.since)}`}
                  actions={
                    <Button
                      variant="outline"
                      size="lg"
                      className="h-11"
                      disabled={unblocking.has(entry.userId)}
                      aria-label={`Odblokovat: ${personLabel(entry)}`}
                      onClick={() => handle(entry)}
                    >
                      Odblokovat
                    </Button>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/** „3. 12.“, or with the year when it isn't this one: when the block began, in Prague time. */
const formatBlockedSince = (since: Date, now: Date = new Date()): string => {
  const pragueYear = (date: Date) =>
    date.toLocaleDateString("cs-CZ", { year: "numeric", timeZone: PRAGUE_TZ })
  return since.toLocaleDateString("cs-CZ", {
    day: "numeric",
    month: "numeric",
    ...(pragueYear(since) === pragueYear(now) ? {} : { year: "numeric" }),
    timeZone: PRAGUE_TZ,
  })
}

/** „Do skupiny se přidají 2 lidé.“ with the Czech plural (review #704). */
export const joinCountSentence = (count: number): string =>
  count === 1
    ? "Do skupiny se přidá 1 člověk."
    : count >= 2 && count <= 4
      ? `Do skupiny se přidají ${count} lidé.`
      : `Do skupiny se přidá ${count} lidí.`
