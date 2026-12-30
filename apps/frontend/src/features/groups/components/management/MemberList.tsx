import { useRef, useState } from "react"
import { useNavigate } from "@tanstack/react-router"
import { Crown } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { useTransferAdmin } from "@/features/groups/hooks/useGroupMutations"
import type { AskRemoval } from "@/features/groups/hooks/useMemberRemoval"

import { MemberRow } from "./MemberRow"
import { TransferAdminDialog } from "./TransferAdminDialog"

/**
 * The active members; an admin hands the group over to a member here (#466): who wants the
 * group kept passes it on and may then leave — the last admin can't. Afterwards the viewer is
 * a member, so the management is no longer theirs: back to the group's page.
 */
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
      className="@container outline-none"
    >
      <ul className="grid grid-cols-1 gap-x-12 gap-y-4 pt-3 @2xl:grid-cols-2">
        {members.map((member) => (
          <MemberRow
            key={member.userId}
            member={member}
            onRemove={(kind) =>
              onRemove({ userId: member.userId, name: personLabel(member), kind }, listRef.current)
            }
          />
        ))}
      </ul>
      {candidates.length > 0 ? (
        <Button
          variant="ghost"
          size="lg"
          // the icon stands under the avatars, not indented by the button's padding
          className="mt-6 -ml-4"
          onClick={() => setIsHandingOver(true)}
        >
          <Crown aria-hidden />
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
