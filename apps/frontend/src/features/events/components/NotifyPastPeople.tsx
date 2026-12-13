import { useId } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"

/**
 * „Dát vědět lidem z minula“ (QA-A062) on a copy of an event that is over: the people who went
 * get an upozornění (and the e-mail, per their settings) once the new one is published. On by
 * default — Meetup's „Copy event“ and Luma's „Invite past guests“ offer it right at publishing.
 * `count`: who went, besides the one copying it.
 */
export function NotifyPastPeople({
  count,
  isChecked,
  onCheckedChange,
}: {
  count: number
  isChecked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
      <Checkbox
        id={id}
        checked={isChecked}
        aria-describedby={`${id}-description`}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
      <Label
        htmlFor={id}
        className="block leading-normal"
      >
        Dát vědět lidem z minula ({count})
      </Label>
      <p
        id={`${id}-description`}
        className="col-start-2 text-sm text-muted-foreground"
      >
        Kdo byl na minulé akci, dostane upozornění, že pořádáš další termín.
      </p>
    </div>
  )
}
