import { Info } from "lucide-react"

import { EmptyState } from "@/components/EmptyState/EmptyState"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

import type { MyGroupsQuery } from "@/features/groups/hooks/useMyGroups"
import { membershipRequestsSummary } from "@/features/groups/lib/myGroups"

import { MyGroupsError } from "./MyGroupsError"
import { MyGroupsLoading } from "./MyGroupsLoading"
import { MyGroupsSection } from "./MyGroupsSection"

/**
 * Moje › Skupiny › Spravuju (Figma C-05, C-05d; #304), as Pořádám in Moje › Akce: the strip
 * on top sums up the requests to decide, a card says how many wait and opens the group's
 * management, where they are decided as an event's requests. „Založit skupinu“ is the page's.
 */
export function RunningGroups({ groups: { sections, error, retry } }: { groups: MyGroupsQuery }) {
  if (error) return <MyGroupsError onRetry={retry} />
  if (!sections) return <MyGroupsLoading />

  const summary = membershipRequestsSummary(sections.running)
  return (
    <div className="flex flex-col gap-6">
      {sections.running.length === 0 ? (
        // Hlas aplikace; „Založit skupinu“ is right there, in the band or floating
        <EmptyState title="Zatím nespravuješ žádnou skupinu">
          Založ ji a parta se bude potkávat pravidelně.
        </EmptyState>
      ) : null}
      {summary ? (
        <Alert
          variant="info"
          role="status"
        >
          <Info />
          <AlertTitle>{summary.title}</AlertTitle>
          <AlertDescription>{summary.groups}</AlertDescription>
        </Alert>
      ) : null}
      <MyGroupsSection
        title="Spravuju"
        groups={sections.running}
      />
    </div>
  )
}
