import { ChevronRight } from "lucide-react"

import { ActivityTile } from "@/components/ActivityTile/ActivityTile"
import { Checkbox } from "@/components/ui/checkbox"
import { type CheckState } from "@/lib/catalog/activitySelection"
import type { ActivityCategory } from "@/lib/catalog/catalogSchemas"
import { cn } from "@/lib/utils"

import { checkedOf } from "./checkedOf"

/** Figma: Picker row/Category — the checkbox selects all of it, the rest opens its activities. */
export function CategoryRow({
  category,
  state,
  isHighlighted,
  onToggle,
  onOpen,
}: {
  category: ActivityCategory
  state: CheckState
  isHighlighted?: boolean
  onToggle: () => void
  onOpen: () => void
}) {
  return (
    <div
      className={cn(
        "flex h-14 items-center gap-3 rounded-lg pl-4",
        isHighlighted ? "bg-muted" : "hover:bg-accent",
      )}
    >
      <Checkbox
        checked={checkedOf(state)}
        onCheckedChange={onToggle}
        aria-label={`Celá kategorie ${category.name}`}
      />
      <button
        type="button"
        onClick={onOpen}
        aria-current={isHighlighted ? "true" : undefined}
        className="flex h-full min-w-0 flex-1 items-center gap-3 rounded-lg pr-4 text-left text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <ActivityTile
          icon={category.icon}
          className="size-10"
        />
        <span className="flex-1 truncate">{category.name}</span>
        <ChevronRight
          aria-hidden
          className="size-4 text-muted-foreground"
        />
      </button>
    </div>
  )
}
