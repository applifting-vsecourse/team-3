import { useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"

import {
  RemoveMemberDialog,
  type Removal,
} from "@/features/groups/components/management/RemoveMemberDialog"

import { useRemoveMember } from "./useGroupMutations"

/** Removing and blocking a member (#63): one confirmation that says what follows, then the toast. */
export function useMemberRemoval(
  groupId: string,
  isRecruitingPaused: boolean,
): { ask: (removal: Removal, returnFocus: () => void) => void; dialog: ReactNode } {
  const remove = useRemoveMember(groupId)
  const [removal, setRemoval] = useState<Removal | null>(null)
  const returnFocus = useRef<(() => void) | undefined>(undefined)
  const confirm = () => {
    if (!removal) return
    const { userId, name, kind } = removal
    remove.mutate(
      { userId, action: kind },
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
    ask: (next, giveFocusBack) => {
      returnFocus.current = giveFocusBack
      setRemoval(next)
    },
    dialog: (
      <RemoveMemberDialog
        removal={removal}
        isRecruitingPaused={isRecruitingPaused}
        onOpenChange={(isOpen) => {
          if (!isOpen) setRemoval(null)
        }}
        isPending={remove.isPending}
        onConfirm={confirm}
        returnFocus={() => returnFocus.current?.()}
      />
    ),
  }
}
