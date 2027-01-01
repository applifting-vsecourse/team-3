import { AttentionCard } from "@/components/AttentionCard/AttentionCard"
import { AttentionRow } from "@/components/AttentionCard/AttentionRow"
import { EmptyState } from "@/components/EmptyState/EmptyState"

import type { MyGroupsQuery } from "@/features/groups/hooks/useMyGroups"
import { groupsWithRequests } from "@/features/groups/lib/myGroups"

import { MyGroupsError } from "./MyGroupsError"
import { MyGroupsLoading } from "./MyGroupsLoading"
import { MyGroupsSection } from "./MyGroupsSection"

/**
 * Moje › Skupiny › Spravuju (Figma C-05, C-05d; #304), as Pořádám in Moje › Akce: on
 * top the groups with requests to decide, each a way to its management, where they are decided
 * as an event's requests. „Založit skupinu“ is the page's.
 */
export function RunningGroups({ groups: { sections, error, retry } }: { groups: MyGroupsQuery }) {
  if (error) return <MyGroupsError onRetry={retry} />
  if (!sections) return <MyGroupsLoading />

  const waiting = groupsWithRequests(sections.running)
  return (
    <div className="flex flex-col gap-6">
      {sections.running.length === 0 ? (
        // Hlas aplikace; „Založit skupinu“ is right there, in the band or floating
        <EmptyState title="Zatím nespravuješ žádnou skupinu">
          Založ ji a parta se bude potkávat pravidelně.
        </EmptyState>
      ) : null}
      {waiting.length > 0 ? (
        <AttentionCard>
          {waiting.map(({ group, reason }) => (
            <AttentionRow
              key={group.id}
              kind="requests"
              title={group.name}
              reason={reason}
              link={{ to: "/skupiny/$groupId/sprava", params: { groupId: group.id } }}
            />
          ))}
        </AttentionCard>
      ) : null}
      <MyGroupsSection
        title="Spravuju"
        groups={sections.running}
      />
    </div>
  )
}
