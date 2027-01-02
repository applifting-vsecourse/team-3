import type { LucideIcon } from "lucide-react"

import { ACTION_ROW_CLASS, ActionRowContent } from "@/components/ActionRow/ActionRow"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** An action row that takes something away, without the arrow: it asks first, in its own window. */
export function DestructiveRow({
  icon,
  label,
  onSelect,
}: {
  icon: LucideIcon
  label: string
  onSelect: () => void
}) {
  return (
    <Button
      variant="ghost"
      className={cn(ACTION_ROW_CLASS, "text-destructive hover:text-destructive")}
      onClick={onSelect}
    >
      <ActionRowContent
        icon={icon}
        trailing={null}
      >
        {label}
      </ActionRowContent>
    </Button>
  )
}
