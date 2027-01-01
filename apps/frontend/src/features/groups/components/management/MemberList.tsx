import { useRef, useState, type RefObject } from "react"

import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { useMemberRemoval } from "@/features/groups/hooks/useMemberRemoval"

import { MemberRow } from "./MemberRow"
import { MemberWindow } from "./MemberWindow"

/** The active members; a tap on one opens what the admin can do with them. */
export function MemberList({
  groupId,
  viewerId,
  members,
  isRecruitingPaused,
  headingRef,
  onTransfer,
}: {
  groupId: string
  viewerId: string
  members: GroupMemberEntry[]
  isRecruitingPaused: boolean
  /** Where the focus goes when the row it would come back to is gone. */
  headingRef: RefObject<HTMLHeadingElement | null>
  onTransfer: (member: GroupMemberEntry, returnFocus: () => void) => void
}) {
  const listRef = useRef<HTMLUListElement>(null)
  const removal = useMemberRemoval(groupId, isRecruitingPaused)
  const [openedId, setOpenedId] = useState<string | null>(null)
  const opened = members.find((member) => member.userId === openedId) ?? null
  const lastOpenedId = useRef<string | null>(null)

  const returnFocus = () => {
    const buttons = listRef.current?.querySelectorAll<HTMLElement>("[data-member-actions]") ?? []
    const row = [...buttons].find((button) => button.dataset.memberActions === lastOpenedId.current)
    ;(row ?? headingRef.current)?.focus()
  }

  return (
    <section
      aria-labelledby="group-members"
      className="flex flex-col gap-4"
    >
      <h2
        id="group-members"
        ref={headingRef}
        tabIndex={-1}
        className="type-card-title outline-none"
      >
        Členové ({members.length})
      </h2>
      <div className="@container rounded-2xl border border-card-border bg-card px-4 py-2 text-card-foreground">
        <ul
          ref={listRef}
          className="grid grid-cols-1 gap-x-8 @xl:grid-cols-2"
        >
          {members.map((member) => (
            <MemberRow
              key={member.userId}
              member={member}
              isViewer={member.userId === viewerId}
              onSelect={() => {
                lastOpenedId.current = member.userId
                setOpenedId(member.userId)
              }}
            />
          ))}
        </ul>
      </div>
      <MemberWindow
        member={opened}
        onClose={() => setOpenedId(null)}
        returnFocus={returnFocus}
        onAction={(action, member) => {
          setOpenedId(null)
          if (action === "transfer") {
            onTransfer(member, returnFocus)
            return
          }
          removal.ask(
            { userId: member.userId, name: personLabel(member), kind: action },
            returnFocus,
          )
        }}
      />
      {removal.dialog}
    </section>
  )
}
