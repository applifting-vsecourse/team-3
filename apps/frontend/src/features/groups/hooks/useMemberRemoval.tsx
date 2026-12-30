import { useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"

import { memberActionsTrigger } from "@/features/groups/components/management/MemberActionsMenu"
import {
  RemoveMemberDialog,
  type Removal,
} from "@/features/groups/components/management/RemoveMemberDialog"

import { useRemoveMember } from "./useGroupMutations"

export type AskRemoval = (removal: Removal, fallback: HTMLElement | null) => void

/**
 * Removing and blocking (#63), from either list: one confirmation that says what follows, then
 * the toast. The focus goes back to the row's „⋯“, or — once the row is gone — to its list.
 */
export function useMemberRemoval(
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
