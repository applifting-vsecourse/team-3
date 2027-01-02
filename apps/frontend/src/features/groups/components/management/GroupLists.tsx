import { useRef, useState } from "react"

import type { GroupDetail, GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { useRequestQueue } from "@/features/groups/hooks/useRequestQueue"

import { AloneCard } from "./AloneCard"
import { ApproveAllDialog } from "./ApproveAllDialog"
import { BlockedList } from "./BlockedList"
import { MemberList } from "./MemberList"
import { RejectMembershipDialog } from "./RejectMembershipDialog"
import { RequestSection } from "./RequestSection"

/**
 * Who waits, who is in and who is blocked, under each other. The windows of the requests live
 * here, not in their section: it leaves the page with the last request while one of them closes.
 */
export function GroupLists({
  group,
  viewerId,
  requests,
  members,
  blocked,
  onTransfer,
}: {
  group: GroupDetail
  viewerId: string
  requests: GroupMemberEntry[]
  members: GroupMemberEntry[]
  blocked: GroupMemberEntry[]
  onTransfer: (member: GroupMemberEntry, returnFocus: () => void) => void
}) {
  const membersHeadingRef = useRef<HTMLHeadingElement>(null)
  const queue = useRequestQueue(group.id, requests, membersHeadingRef)
  const [rejecting, setRejecting] = useState<GroupMemberEntry | null>(null)
  const [isApprovingAll, setIsApprovingAll] = useState(false)
  // once shown, the list stays: unblocking the last one doesn't hide where the focus is (#63)
  const [hasSeenBlocked, setHasSeenBlocked] = useState(blocked.length > 0)
  if (blocked.length > 0 && !hasSeenBlocked) setHasSeenBlocked(true)
  const isPaused = group.recruitingPaused === true
  const isAlone = requests.length === 0 && members.length <= 1

  return (
    <div className="flex flex-col gap-8 md:gap-10">
      {isPaused ? (
        <p>
          Nábor je zastavený: sám se nikdo nepřidá ani nepožádá. Pozvánky od tebe platí dál, nábor
          zapneš v Nastavení.
        </p>
      ) : null}
      {requests.length > 0 ? (
        <RequestSection
          queue={queue}
          onReject={setRejecting}
          onApproveAll={() => setIsApprovingAll(true)}
        />
      ) : null}
      {isAlone && !isPaused ? <AloneCard type={group.type} /> : null}
      <MemberList
        groupId={group.id}
        viewerId={viewerId}
        members={members}
        isRecruitingPaused={isPaused}
        headingRef={membersHeadingRef}
        onTransfer={onTransfer}
      />
      {hasSeenBlocked ? (
        <BlockedList
          groupId={group.id}
          blocked={blocked}
        />
      ) : null}
      <RejectMembershipDialog
        queue={queue}
        request={rejecting}
        onClose={() => setRejecting(null)}
        isRecruitingPaused={isPaused}
      />
      <ApproveAllDialog
        queue={queue}
        isOpen={isApprovingAll}
        onOpenChange={setIsApprovingAll}
      />
    </div>
  )
}
