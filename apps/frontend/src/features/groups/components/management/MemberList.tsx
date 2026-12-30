import { useRef, useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { Ban, Crown, UserMinus } from "lucide-react"
import { toast } from "sonner"

import { PersonRow } from "@/components/PersonRow/PersonRow"
import { Button } from "@/components/ui/button"
import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { useTransferAdmin } from "@/features/groups/hooks/useGroupMutations"
import type { AskRemoval } from "@/features/groups/hooks/useMemberRemoval"

import { MemberActionsMenu } from "./MemberActionsMenu"
import { TransferAdminDialog } from "./TransferAdminDialog"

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

export function MemberList({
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
