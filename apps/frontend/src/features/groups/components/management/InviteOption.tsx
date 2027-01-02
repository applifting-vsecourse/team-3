import { ChevronRight, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

/** One way to invite: icon, name and the one sentence that tells it from the others. */
export function InviteOption({
  icon: Icon,
  label,
  description,
  onSelect,
}: {
  icon: LucideIcon
  label: string
  description: string
  onSelect: () => void
}) {
  return (
    <li>
      <Button
        variant="ghost"
        className="h-auto min-h-12 w-full justify-start gap-3 px-2 py-2 text-left whitespace-normal"
        onClick={onSelect}
      >
        <Icon
          aria-hidden
          className="size-5 shrink-0"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{label}</span>
          <span className="text-caption font-normal text-muted-foreground">{description}</span>
        </span>
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0"
        />
      </Button>
    </li>
  )
}
