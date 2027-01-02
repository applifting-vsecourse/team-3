import { useRef, useState, type ReactNode } from "react"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"

import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import {
  TransferAdminDialog,
  type TransferCandidate,
} from "@/features/groups/components/management/TransferAdminDialog"

import { useTransferAdmin } from "./useGroupMutations"

/**
 * Handing the group over (#466), from a member's window or from the settings, where it asks to
 * whom. Afterwards the viewer is a member and the management is no longer theirs: back to the
 * group's page.
 */
export function useAdminTransfer(
  groupId: string,
  members: GroupMemberEntry[],
): {
  /** Somebody to hand it over to. */
  isPossible: boolean
  /** Without a member it asks to whom. */
  ask: (member?: GroupMemberEntry, returnFocus?: () => void) => void
  dialog: ReactNode
} {
  const navigate = useNavigate()
  const transfer = useTransferAdmin(groupId)
  const [isOpen, setIsOpen] = useState(false)
  const [asked, setAsked] = useState<TransferCandidate | null>(null)
  const returnFocus = useRef<(() => void) | undefined>(undefined)
  const candidates = members.filter((member) => member.role === "member").map(toCandidate)

  // mutateAsync, not mutate's callbacks (QA-A331): the refetched group says the viewer is no
  // admin any more, the page swaps the management for its notice, and a callback of an unmounted
  // component would never run — no toast, no way on
  const confirm = async ({ userId, name }: TransferCandidate) => {
    try {
      await transfer.mutateAsync(userId)
    } catch (error) {
      // the API's message says why (they left meanwhile, the group is inactive)
      toast.error((error as Error).message)
      return
    }
    setIsOpen(false)
    toast.success(`Správcem skupiny je teď ${name}`)
    void navigate({ to: "/skupiny/$groupId", params: { groupId }, replace: true })
  }

  return {
    isPossible: candidates.length > 0,
    ask: (member, giveFocusBack) => {
      returnFocus.current = giveFocusBack
      setAsked(member ? toCandidate(member) : null)
      setIsOpen(true)
    },
    dialog: (
      <TransferAdminDialog
        candidates={asked ? [asked] : candidates}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        isPending={transfer.isPending}
        onConfirm={confirm}
        returnFocus={() => returnFocus.current?.()}
      />
    ),
  }
}

const toCandidate = (member: GroupMemberEntry): TransferCandidate => ({
  userId: member.userId,
  name: personLabel(member),
})
