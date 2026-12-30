import {
  isActivityChecked,
  toggleActivity,
  type ActivityMatch,
  type ActivitySelection,
} from "@/lib/catalog/activitySelection"
import { cn } from "@/lib/utils"

import { ActivityRow } from "./ActivityRow"

/** Search results or the „Jiné…“: each activity with its category on the right. */
export function ActivityRows({
  rows,
  selection,
  onChange,
  label,
  className,
}: {
  rows: ActivityMatch[]
  selection: ActivitySelection
  onChange: (selection: ActivitySelection) => void
  label: string
  className?: string
}) {
  return (
    <ul
      aria-label={label}
      className={cn("flex flex-col", className)}
    >
      {rows.map(({ category, activity, matchedKeyword }) => (
        <li key={activity.id}>
          <ActivityRow
            name={activity.name}
            matchedKeyword={matchedKeyword}
            hint={category.name}
            isChecked={isActivityChecked(selection, category, activity)}
            onToggle={() => onChange(toggleActivity(selection, category, activity))}
          />
        </li>
      ))}
    </ul>
  )
}
