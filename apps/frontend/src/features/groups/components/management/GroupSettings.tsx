import { KeyRound } from "lucide-react"

import { ACTION_ROW_CLASS, ActionRowContent } from "@/components/ActionRow/ActionRow"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"

import { DeactivateGroupButton } from "./DeactivateGroupButton"
import { RecruitingSwitch } from "./RecruitingSwitch"

/** What an admin changes once in a while, last on a phone; what can't be taken back at the end. */
export function GroupSettings({
  group,
  onTransfer,
  onDeactivated,
  className,
}: {
  group: GroupDetail
  /** Left out while there is nobody to hand the group over to. */
  onTransfer?: () => void
  onDeactivated: () => void
  className?: string
}) {
  return (
    <section
      aria-labelledby="group-settings"
      className={cn("flex flex-col gap-3", className)}
    >
      <h2
        id="group-settings"
        className="type-card-title"
      >
        Nastavení
      </h2>
      <RecruitingSwitch group={group} />
      {onTransfer ? (
        // the icon stands under the headings, the hover reaches over them
        <Button
          variant="ghost"
          className={cn(ACTION_ROW_CLASS, "-mx-3 w-auto")}
          onClick={onTransfer}
        >
          <ActionRowContent icon={KeyRound}>Předat správcovství</ActionRowContent>
        </Button>
      ) : null}
      <DeactivateGroupButton
        groupId={group.id}
        groupName={group.name}
        onDeactivated={onDeactivated}
      />
    </section>
  )
}
