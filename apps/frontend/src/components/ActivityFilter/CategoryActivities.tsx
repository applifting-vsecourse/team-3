import { useId } from "react"

import { ActivityTile } from "@/components/ActivityTile/ActivityTile"
import { Checkbox } from "@/components/ui/checkbox"
import {
  categoryState,
  isActivityChecked,
  toggleActivity,
  toggleCategory,
  type ActivitySelection,
} from "@/lib/catalog/activitySelection"
import type { ActivityCategory } from "@/lib/catalog/catalogSchemas"
import { cn } from "@/lib/utils"

import { ActivityRow } from "./ActivityRow"
import { checkedOf } from "./checkedOf"

export function CategoryActivities({
  category,
  selection,
  onChange,
  className,
}: {
  category: ActivityCategory
  selection: ActivitySelection
  onChange: (selection: ActivitySelection) => void
  className?: string
}) {
  const wholeId = useId()
  return (
    <div className={cn("flex flex-col", className)}>
      <div className="flex h-14 items-center gap-3 rounded-lg px-4 hover:bg-accent">
        <Checkbox
          id={wholeId}
          checked={checkedOf(categoryState(selection, category))}
          onCheckedChange={() => onChange(toggleCategory(selection, category))}
        />
        <label
          htmlFor={wholeId}
          className="flex flex-1 cursor-pointer items-center gap-3 text-sm font-medium"
        >
          <ActivityTile
            icon={category.icon}
            className="size-10"
          />
          Celá kategorie
        </label>
      </div>
      <div
        aria-hidden
        className="h-px bg-border"
      />
      <ul className="flex flex-col">
        {category.activities.map((activity) => (
          <li key={activity.id}>
            <ActivityRow
              name={activity.name}
              isChecked={isActivityChecked(selection, category, activity)}
              onToggle={() => onChange(toggleActivity(selection, category, activity))}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}
