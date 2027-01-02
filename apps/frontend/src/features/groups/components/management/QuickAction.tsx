import { ChevronRight, type LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * One of the group's everyday actions: a `Button` with this class, `QuickActionContent` inside and
 * the full label as its `aria-label`. On a phone three tiles side by side, on desktop a row.
 */
export const QUICK_ACTION_CLASS = cn(
  "h-18 min-w-0 flex-1 flex-col gap-1 rounded-xl border border-card-border bg-card px-1 text-caption font-medium whitespace-normal has-[>svg]:px-1",
  "md:-mx-2 md:h-auto md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-lg md:border-0 md:bg-transparent md:px-2 md:py-2 md:text-left md:text-sm md:font-semibold md:hover:bg-accent md:has-[>svg]:px-2",
)

export function QuickActionContent({
  icon: Icon,
  shortLabel,
  label = shortLabel,
  description,
}: {
  icon: LucideIcon
  /** A third of a phone's width. */
  shortLabel: string
  label?: string
  /** Only where there is room for it, on desktop. */
  description: string
}) {
  return (
    <>
      <span className="md:grid md:size-10 md:shrink-0 md:place-items-center md:rounded-xl md:border md:border-tile-border md:bg-secondary md:text-secondary-foreground">
        <Icon
          aria-hidden
          className="size-5"
        />
      </span>
      <span className="md:hidden">{shortLabel}</span>
      <span className="hidden min-w-0 flex-1 flex-col gap-0.5 md:flex">
        {label}
        <span className="font-normal text-muted-foreground">{description}</span>
      </span>
      <ChevronRight
        aria-hidden
        className="hidden size-4 md:block"
      />
    </>
  )
}
