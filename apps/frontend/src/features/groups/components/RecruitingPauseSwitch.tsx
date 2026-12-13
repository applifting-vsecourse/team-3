import { useId } from "react"

import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { useSetRecruitingPaused } from "@/features/groups/hooks/useGroupMutations"

/**
 * „Nenabíráme nové členy“ in the group's management (#606), for every admin. As the profile's
 * switch, it acts at once: while it saves it shows the new state and ignores further presses,
 * and a failure puts the saved state back and says so.
 */
export function RecruitingPauseSwitch({ group }: { group: GroupDetail }) {
  const switchId = useId()
  const hintId = useId()
  const save = useSetRecruitingPaused(group.id)
  const isPaused = (save.isPending ? save.variables : undefined) ?? group.recruitingPaused ?? false
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Label
            htmlFor={switchId}
            className="text-body leading-snug font-semibold"
          >
            Nenabíráme nové členy
          </Label>
          <p
            id={hintId}
            className="text-sm text-muted-foreground"
          >
            {/* the team's rule (5. 12.): the admins' invites still work, so say it (QA-A098) */}
            Skupina zmizí z nabídky skupin a nikdo nový se nepřidá ani nepožádá. Pozvánky od správců
            platí dál, čekající žádosti zůstanou.
          </p>
        </div>
        <Switch
          id={switchId}
          checked={isPaused}
          aria-describedby={hintId}
          aria-busy={save.isPending}
          onCheckedChange={(isOn) => {
            if (!save.isPending) save.mutate(isOn)
          }}
          className="mt-1"
        />
      </div>
      {save.isError ? (
        <p
          role="alert"
          className="text-sm text-destructive"
        >
          {save.error.message || "Nastavení se nepodařilo uložit. Zkus to znovu."}
        </p>
      ) : null}
    </div>
  )
}
