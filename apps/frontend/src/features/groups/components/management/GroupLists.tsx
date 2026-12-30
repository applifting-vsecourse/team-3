import { useState, type ReactNode } from "react"

import { ManagementTabs } from "@/components/ManagementTabs/ManagementTabs"
import { cn } from "@/lib/utils"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import { useMemberRemoval } from "@/features/groups/hooks/useMemberRemoval"

import { BlockedList } from "./BlockedList"
import { MemberList } from "./MemberList"
import { RequestList } from "./RequestList"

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
export function GroupLists({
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
