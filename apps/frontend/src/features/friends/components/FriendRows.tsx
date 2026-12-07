import { useRef } from "react"
import { Check, Loader2, X } from "lucide-react"
import { toast } from "sonner"

import { PersonRow } from "@/components/PersonRow/PersonRow"
import { Button } from "@/components/ui/button"
import { focusAfterRemoval } from "@/lib/focusAfterRemoval"
import { personLabel } from "@/lib/person"
import { cn } from "@/lib/utils"

import type { FriendPerson, FriendRequest } from "@/features/friends/api/friendsSchemas"
import { useFriendshipChange } from "@/features/friends/hooks/useFriendMutations"
import { interestsLine } from "@/features/friends/lib/friends"

const date = (value: Date) =>
  value.toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric" })
const showError = (error: Error) => toast.error(error.message)

// rows under one another on a phone, two side by side from md (Figma B-05fd, B-09d); no lines
// between people, the space separates them (N46)
export const ROWS = "grid grid-cols-1 gap-x-12 md:grid-cols-2"
const ROW = "py-3"

/** A friend: avatar, name to their profile, interests (Figma Person row, Member). */
export function FriendRow({ person, className }: { person: FriendPerson; className?: string }) {
  return (
    <li className={cn(ROW, className)}>
      <PersonRow
        name={person.nickname}
        fullName={person.fullName}
        userId={person.id}
        description={interestsLine(person)}
      />
    </li>
  )
}

/**
 * A request (Figma Person row, Request): waiting for me — „Odmítnout“ (quietly) and „Přijmout“;
 * mine — „Zrušit žádost“, also after a silent rejection (decided 18. 11.).
 */
export function FriendRequestRow({
  request,
  direction,
  onDecided,
}: {
  request: FriendRequest
  direction: "incoming" | "outgoing"
  /** What else to refresh once it's decided: the bell, whose upozornění on it is gone (#430). */
  onDecided?: () => Promise<unknown>
}) {
  const accept = useFriendshipChange("accept", onDecided)
  const reject = useFriendshipChange("reject", onDecided)
  const cancel = useFriendshipChange("cancel", onDecided)
  const isPending = accept.isPending || reject.isPending || cancel.isPending
  const { person } = request
  const isIncoming = direction === "incoming"
  const row = useRef<HTMLLIElement>(null)
  // decided, the row goes: the focus moves on, not to <body> (QA-A172). The last one takes its
  // section and heading along; the tab's panel stays
  const decided = (message: string) => {
    const moveFocus = focusAfterRemoval(
      row.current,
      row.current?.closest<HTMLElement>('[role="tabpanel"]'),
    )
    return () => {
      toast.success(message)
      moveFocus()
    }
  }
  // the same three words in every row: whose request, for a screen reader (QA-A172)
  const whose = <span className="sr-only"> žádost od {personLabel(person)}</span>
  return (
    <li
      ref={row}
      className={ROW}
    >
      <PersonRow
        name={person.nickname}
        fullName={person.fullName}
        userId={person.id}
        description={
          isIncoming
            ? `Posílá ti žádost · ${date(request.requestedAt)}`
            : `Žádost odeslána ${date(request.requestedAt)}`
        }
        actions={
          isIncoming ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  reject.mutate(person.id, {
                    onSuccess: decided("Žádost odmítnuta."),
                    onError: showError,
                  })
                }
              >
                {reject.isPending ? <Loader2 className="animate-spin" /> : <X aria-hidden />}
                Odmítnout
                {whose}
              </Button>
              <Button
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  accept.mutate(person.id, {
                    onSuccess: decided(`${personLabel(person)} je teď mezi přáteli.`),
                    onError: showError,
                  })
                }
              >
                {accept.isPending ? <Loader2 className="animate-spin" /> : <Check aria-hidden />}
                Přijmout
                {whose}
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              className="w-fit"
              disabled={isPending}
              onClick={() =>
                cancel.mutate(person.id, {
                  onSuccess: decided("Žádost je zrušená."),
                  onError: showError,
                })
              }
            >
              {cancel.isPending ? <Loader2 className="animate-spin" /> : <X aria-hidden />}
              Zrušit žádost
              <span className="sr-only"> pro {personLabel(person)}</span>
            </Button>
          )
        }
      />
    </li>
  )
}
